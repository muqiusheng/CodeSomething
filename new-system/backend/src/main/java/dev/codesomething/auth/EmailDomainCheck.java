package dev.codesomething.auth;

import dev.codesomething.api.ApiException;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Hashtable;
import java.util.Map;
import java.util.concurrent.Semaphore;
import javax.naming.Context;
import javax.naming.NameNotFoundException;
import javax.naming.NamingException;
import javax.naming.directory.DirContext;
import javax.naming.directory.InitialDirContext;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

@Component
final class EmailDomainCheck {
    @FunctionalInterface
    interface Resolver {
        DirContext open() throws NamingException;
    }

    private final boolean enabled;
    private final Resolver resolver;
    private final URI relay;
    private final HttpClient client;
    private final Semaphore queries = new Semaphore(16);

    @Autowired
    EmailDomainCheck(@Value("${cs.mail.check-domain}") boolean enabled,
                     @Value("${cs.mail.dns-relay-url}") String relayUrl) {
        this(enabled, EmailDomainCheck::openDns, relayUrl.isBlank() ? null : URI.create(relayUrl));
    }

    EmailDomainCheck(boolean enabled, Resolver resolver) {
        this(enabled, resolver, null);
    }

    private EmailDomainCheck(boolean enabled, Resolver resolver, URI relay) {
        this.enabled = enabled;
        this.resolver = resolver;
        this.relay = relay;
        this.client = relay == null ? null : HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2)).build();
    }

    void requireRoute(String email) {
        if (!enabled) return;
        if (!queries.tryAcquire()) throw unavailable();
        String domain = email.substring(email.lastIndexOf('@') + 1) + ".";
        DirContext dns = null;
        try {
            if (relay != null) {
                if (!relayHasRoute(domain)) throw invalidDomain();
                return;
            }
            dns = resolver.open();
            if (!hasRoute(dns, domain)) throw invalidDomain();
        } catch (NameNotFoundException e) {
            throw invalidDomain();
        } catch (NamingException e) {
            throw unavailable();
        } finally {
            try {
                if (dns != null) dns.close();
            } catch (NamingException ignored) {
                // DNS result is already available.
            } finally {
                queries.release();
            }
        }
    }

    private boolean relayHasRoute(String domain) {
        var request = HttpRequest.newBuilder(URI.create(relay + "?domain=" + domain))
            .timeout(Duration.ofSeconds(4)).GET().build();
        try {
            return switch (client.send(request, HttpResponse.BodyHandlers.discarding()).statusCode()) {
                case 204 -> true;
                case 404 -> false;
                default -> throw unavailable();
            };
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw unavailable();
        } catch (IOException e) {
            throw unavailable();
        }
    }

    private static DirContext openDns() throws NamingException {
        var settings = new Hashtable<String, String>();
        settings.put(Context.INITIAL_CONTEXT_FACTORY, "com.sun.jndi.dns.DnsContextFactory");
        settings.put("com.sun.jndi.dns.timeout.initial", "1000");
        settings.put("com.sun.jndi.dns.timeout.retries", "1");
        return new InitialDirContext(settings);
    }

    private static boolean hasRoute(DirContext dns, String domain) throws NamingException {
        var mx = dns.getAttributes(domain, new String[]{"MX"}).get("MX");
        if (mx != null && mx.size() > 0) {
            for (int index = 0; index < mx.size(); index++) {
                String[] record = mx.get(index).toString().strip().split("\\s+");
                if (record.length == 2 && !record[1].equals(".")) return true;
            }
            return false; // Null MX explicitly declines all mail (RFC 7505).
        }
        // A domain with no MX can still receive mail at its own address (RFC 5321).
        return dns.getAttributes(domain, new String[]{"A"}).get("A") != null
            || dns.getAttributes(domain, new String[]{"AAAA"}).get("AAAA") != null;
    }

    private static ApiException invalidDomain() {
        return new ApiException(HttpStatus.BAD_REQUEST, "EMAIL_DOMAIN_INVALID",
            "这个邮箱域名不存在或不接收邮件，请检查 @ 后面的地址。", Map.of("field", "email"));
    }

    private static ApiException unavailable() {
        return new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "EMAIL_DOMAIN_CHECK_UNAVAILABLE",
            "暂时无法检查邮箱域名，请稍后重试。", Map.of("field", "email"));
    }
}
