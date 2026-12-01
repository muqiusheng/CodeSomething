package dev.codesomething.auth;

import com.sun.net.httpserver.HttpServer;
import dev.codesomething.api.ApiException;
import java.net.InetSocketAddress;
import javax.naming.CommunicationException;
import javax.naming.NameNotFoundException;
import javax.naming.directory.BasicAttributes;
import javax.naming.directory.DirContext;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class EmailDomainCheckTest {
    @Test void usesPrivateResolverAndPreservesItsStatus() throws Exception {
        var relay = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        relay.createContext("/check", exchange -> {
            int status = switch (exchange.getRequestURI().getRawQuery()) {
                case "domain=college.example." -> 204;
                case "domain=missing.invalid." -> 404;
                case "domain=retry.example." -> 503;
                default -> 400;
            };
            exchange.sendResponseHeaders(status, -1);
            exchange.close();
        });
        relay.start();
        try {
            var check = new EmailDomainCheck(true, "http://127.0.0.1:" + relay.getAddress().getPort() + "/check");
            assertDoesNotThrow(() -> check.requireRoute("user@college.example"));
            assertEquals("EMAIL_DOMAIN_INVALID",
                assertThrows(ApiException.class, () -> check.requireRoute("user@missing.invalid")).code);
            assertEquals("EMAIL_DOMAIN_CHECK_UNAVAILABLE",
                assertThrows(ApiException.class, () -> check.requireRoute("user@retry.example")).code);
        } finally {
            relay.stop(0);
        }
    }

    @Test void rejectsMissingDomainAndNullMxBeforeSending() throws Exception {
        var dns = mock(DirContext.class);
        var check = new EmailDomainCheck(true, () -> dns);
        when(dns.getAttributes(eq("missing.invalid."), aryEqFor("MX"))).thenThrow(new NameNotFoundException());
        when(dns.getAttributes(eq("no-mail.example."), aryEqFor("MX"))).thenReturn(new BasicAttributes("MX", "0 ."));
        for (String domain : new String[]{"missing.invalid", "no-mail.example"}) {
            var error = assertThrows(ApiException.class, () -> check.requireRoute("user@" + domain));
            assertEquals("EMAIL_DOMAIN_INVALID", error.code);
            assertEquals(400, error.status.value());
        }
        verify(dns, times(2)).close();
    }

    @Test void acceptsCustomMxAndImplicitIpv6ButRejectsNoRecords() throws Exception {
        var dns = mock(DirContext.class);
        var check = new EmailDomainCheck(true, () -> dns);
        when(dns.getAttributes(anyString(), any(String[].class))).thenReturn(new BasicAttributes());
        when(dns.getAttributes(eq("college.example."), aryEqFor("MX")))
            .thenReturn(new BasicAttributes("MX", "10 mail.college.example."));
        when(dns.getAttributes(eq("legacy.example."), aryEqFor("AAAA")))
            .thenReturn(new BasicAttributes("AAAA", "2001:db8::1"));
        assertDoesNotThrow(() -> check.requireRoute("user@college.example"));
        assertDoesNotThrow(() -> check.requireRoute("user@legacy.example"));
        assertEquals("EMAIL_DOMAIN_INVALID",
            assertThrows(ApiException.class, () -> check.requireRoute("user@empty.example")).code);
    }

    @Test void dnsTimeoutIsRetryable() throws Exception {
        var dns = mock(DirContext.class);
        when(dns.getAttributes(anyString(), any(String[].class))).thenThrow(new CommunicationException());
        var check = new EmailDomainCheck(true, () -> dns);
        var error = assertThrows(ApiException.class, () -> check.requireRoute("user@college.example"));
        assertEquals("EMAIL_DOMAIN_CHECK_UNAVAILABLE", error.code);
        assertEquals(503, error.status.value());
        verify(dns).close();
    }

    private static String[] aryEqFor(String type) {
        return org.mockito.AdditionalMatchers.aryEq(new String[]{type});
    }
}
