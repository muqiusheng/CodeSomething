package dev.codesomething.auth;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.assertEquals;

class VerificationMailTest {
    @Test void smtpUsesAuthenticationAndRequiresTheConfiguredTlsVariant() {
        for (int port : new int[]{465, 587}) {
            var props = VerificationMail.ConfigurationFactory.smtpProperties(port);
            assertEquals("true", props.getProperty("mail.smtp.auth"));
            assertEquals("true", props.getProperty("mail.smtp.ssl.checkserveridentity"));
            assertEquals(Boolean.toString(port == 465), props.getProperty("mail.smtp.ssl.enable"));
            assertEquals(Boolean.toString(port == 587), props.getProperty("mail.smtp.starttls.enable"));
            assertEquals(Boolean.toString(port == 587), props.getProperty("mail.smtp.starttls.required"));
            for (String timeout : new String[]{"connectiontimeout", "timeout", "writetimeout"})
                assertEquals("10000", props.getProperty("mail.smtp." + timeout));
        }
    }
}
