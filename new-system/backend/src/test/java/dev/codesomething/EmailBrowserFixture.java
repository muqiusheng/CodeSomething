package dev.codesomething;

import com.sun.net.httpserver.HttpServer;
import dev.codesomething.auth.VerificationMail;
import dev.codesomething.storage.LearningDataSource;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

/** Test classpath only. The browser harness supplies a new directory and a private mailbox key. */
public class EmailBrowserFixture {
    public static void main(String[] args) throws Exception {
        var fixture = new PublicAccessTest();
        fixture.data = Files.createDirectory(Path.of(args[0]).resolve("fixture-db"));
        String password = System.getenv().getOrDefault("CS_QA_ADMIN_PASSWORD", "Initial-Admin-Password-92");
        var app = fixture.start("--server.address=127.0.0.1", "--server.port="+args[1],
                "--cs.auth.initial-password="+password,
                "--spring.datasource.url=jdbc:sqlite:"+fixture.data.resolve("codesomething.db"));
        var db = new JdbcTemplate(app.getBean(LearningDataSource.class).primary());
        String hash = new BCryptPasswordEncoder().encode("Local-Example-Student-92");
        for (int i=0;i<4;i++) {
            String name="legacy-"+i;
            db.update("""
                INSERT INTO users(id,username,password_hash,role,status,email,created_at,updated_at)
                VALUES(?,?,?,'ROLE_STUDENT','active',?,datetime('now'),datetime('now'))
                """,UUID.randomUUID().toString(),name,hash,i%2==0?null:name+"@example.test");
        }
        var mail = (VerificationMail.Capture)app.getBean(VerificationMail.class);
        var mailbox = HttpServer.create(new InetSocketAddress("127.0.0.1",Integer.parseInt(args[2])),0);
        String key = System.getenv("CS_QA_MAILBOX_KEY");
        if(key==null || key.length()<24) throw new IllegalArgumentException("Supply a temporary mailbox key");
        mailbox.createContext("/mail/",exchange -> {
            if (!("Bearer "+key).equals(exchange.getRequestHeaders().getFirst("Authorization"))) {
                exchange.sendResponseHeaders(403,-1);
            } else {
                String address=exchange.getRequestURI().getPath().substring(6);
                var letter=mail.latest(address);
                if(letter==null) exchange.sendResponseHeaders(404,-1);
                else {
                    byte[] bytes=letter.body().getBytes(StandardCharsets.UTF_8);
                    exchange.sendResponseHeaders(200,bytes.length);
                    exchange.getResponseBody().write(bytes);
                }
            }
            exchange.close();
        });
        mailbox.start();
        try { System.in.read(); }
        finally { mailbox.stop(0);app.close(); }
    }
}
