package dev.codesomething;

import dev.codesomething.auth.VerificationMail;
import dev.codesomething.storage.LearningDataSource;
import java.net.http.HttpResponse;
import java.nio.file.Path;
import java.util.*;
import java.util.concurrent.*;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.jdbc.core.JdbcTemplate;
import org.sqlite.SQLiteDataSource;
import tools.jackson.databind.json.JsonMapper;
import static org.junit.jupiter.api.Assertions.*;

class EmailAccountTest {
    @TempDir Path data;
    final PublicAccessTest api = new PublicAccessTest();
    final JsonMapper json = JsonMapper.builder().build();
    static final String STUDENT_PASSWORD="Acceptance-Student-92";
    static final String ADMIN_PASSWORD="Initial-Admin-Password-92";
    ConfigurableApplicationContext start(String... options) { api.data=data; return api.start(options); }
    JdbcTemplate db(ConfigurableApplicationContext app) {
        return new JdbcTemplate(app.getBean(LearningDataSource.class).primary());
    }
    VerificationMail.Capture inbox(ConfigurableApplicationContext app) {
        return (VerificationMail.Capture)app.getBean(VerificationMail.class);
    }
    String admin(ConfigurableApplicationContext app) throws Exception { return api.token(api.login(app,"admin",ADMIN_PASSWORD)); }
    HttpResponse<String> post(ConfigurableApplicationContext app,String path,Map<String,String> body,String token) throws Exception {
        return api.request(app,"POST","/auth/"+path,json.writeValueAsString(body),token,null);
    }
    HttpResponse<String> confirm(ConfigurableApplicationContext app,String path,String email,String code,String token) throws Exception {
        return post(app,path,Map.of("email",email,"code",code,"newPassword","Changed-Password-123"),token);
    }
    void status(int expected,HttpResponse<String> response) {
        assertEquals(expected,response.statusCode(),response.body());
    }
    void quota(ConfigurableApplicationContext app,String token,int value) throws Exception {
        status(200,api.request(app,"PATCH","/admin/registration","{\"total\":"+value+"}",token,null));
    }

    @Test void emailLoginUsesFieldPriorityAndIgnoresCase() throws Exception {
        try (var app = start()) {
            String email = "a".repeat(64) + "@" + "b".repeat(62) + "." + "c".repeat(62) + "." + "d".repeat(63);
            var registration = api.register(app, "mail-learner", email, api.emailCode(app, email));
            status(200, registration);
            String userId = json.readTree(registration.body()).path("userId").asText();

            var login = post(app, "login", Map.of("email", "  " + email.toUpperCase(Locale.ROOT) + "  ",
                "identifier", "missing", "username", "admin", "password", STUDENT_PASSWORD), null);
            status(200, login);
            assertEquals(userId, json.readTree(login.body()).path("userId").asText());
            status(200, post(app, "login", Map.of("email", " ", "identifier", email,
                "username", "admin", "password", STUDENT_PASSWORD), null));
            status(401, post(app, "login", Map.of("email", "missing@example.test", "identifier", email,
                "username", "mail-learner", "password", STUDENT_PASSWORD), null));
        }
    }

    @Test void fiveWrongEmailPasswordsLockBothLoginMethodsAndRecordAnAuditEntry() throws Exception {
        String email = "lock-learner@example.test";
        String userId;
        try (var app = start()) {
            var registration = api.register(app, "lock-learner", email, api.emailCode(app, email));
            status(200, registration);
            userId = json.readTree(registration.body()).path("userId").asText();
            for (int attempt = 0; attempt < 5; attempt++) {
                status(401, post(app, "login", Map.of("email", email, "password", "Wrong-Password-92"), null));
            }
        }
        // Restart clears the IP rate window while retaining the account lock.
        try (var app = start()) {
            var locked = post(app, "login", Map.of("email", email, "password", STUDENT_PASSWORD), null);
            status(429, locked);
            assertEquals("ACCOUNT_LOCKED", json.readTree(locked.body()).path("code").asText());
            var usernameLocked = api.login(app, "lock-learner", STUDENT_PASSWORD);
            status(429, usernameLocked);
            assertEquals("ACCOUNT_LOCKED", json.readTree(usernameLocked.body()).path("code").asText());
            var audit = api.adminJson(app, "/admin/audit?action=account_locked", admin(app));
            assertEquals(userId, audit.path("items").get(0).path("target_id").asText());
        }
    }

    @Test void invalidAddressesAreRejectedBeforeDelivery() throws Exception {
        try (var app = start("--cs.mail.mode=disabled")) {
            for (String email : List.of("a..b@qq.com", ".a@qq.com", "a.@qq.com", "a@qq..com",
                    "a@-example.com", "a@example-.com", "a@school.edu.cn.")) {
                status(400, api.sendCode(app, "register", email, null));
            }
            assertEquals(0, db(app).queryForObject("SELECT count(*) FROM email_send_requests", Integer.class));
        }
    }

    @Test void deliveryFailureReleasesOnlySynchronousCooldownAndCountsResetFailures() throws Exception {
        try (var app = start("--cs.mail.mode=disabled")) {
            String admin = admin(app);
            String email = "retry@example.test";
            for (int attempt = 0; attempt < 8; attempt++) {
                var failed = api.sendCode(app, "register", email, null);
                status(503, failed);
                assertEquals("MAIL_UNAVAILABLE", json.readTree(failed.body()).path("code").asText());
            }
            status(429, api.sendCode(app, "register", email, null));
            assertEquals(8, db(app).queryForObject(
                "SELECT count(*) FROM email_codes WHERE consumed=1 AND purpose='register'", Integer.class));
            assertEquals(8, db(app).queryForObject(
                "SELECT count(*) FROM email_send_requests WHERE purpose='register_failed'", Integer.class));
            assertEquals(8, api.adminJson(app, "/admin/system/health", admin).path("mail").path("recentFailures24h").asInt());

            String hash = new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder().encode(STUDENT_PASSWORD);
            db(app).update("""
                INSERT INTO users(id,username,email,password_hash,role,status,created_at,updated_at)
                VALUES('mail-legacy','mail-legacy',NULL,?,'ROLE_STUDENT','active','then','then')
                """, hash);
            String learner = api.token(api.login(app, "mail-legacy", STUDENT_PASSWORD));
            var me = api.adminJson(app, "/auth/me", learner);
            assertEquals("mail-legacy", me.path("username").asText());
            assertTrue(me.path("email").isNull());
            for (int attempt = 0; attempt < 2; attempt++)
                status(503, api.sendCode(app, "verify-email", "legacy@example.test", learner));

            db(app).update("UPDATE users SET email='legacy@example.test',email_verified_at='then' WHERE id='mail-legacy'");
            var reset = api.sendCode(app, "forgot-password", "legacy@example.test", null);
            status(200, reset);
            assertEquals(reset.body(), api.sendCode(app, "forgot-password", "unknown@example.test", null).body());
            api.awaitAdmin(app, "/admin/system/health", admin, node -> node.path("mail").path("recentFailures24h").asInt() == 11);
            status(429, api.sendCode(app, "forgot-password", "legacy@example.test", null));
        }
    }
    @Test void oneRemainingSeatAndFreezeDeleteReallocation() throws Exception {
        try(var app=start("--cs.trial.quota-default=1")) {
            String admin=admin(app);
            var mails=List.of("one@example.test","two@example.test");
            var codes=List.of(api.emailCode(app,mails.get(0)),api.emailCode(app,mails.get(1)));
            try(var pool=Executors.newFixedThreadPool(2)) {
                var gate=new CountDownLatch(1);
                var futures=new ArrayList<Future<HttpResponse<String>>>();
                for(int i=0;i<2;i++) {
                    final int n=i;
                    futures.add(pool.submit(()->{ gate.await();return api.register(app,"seat-"+n,mails.get(n),codes.get(n)); }));
                }
                gate.countDown();
                var responses=List.of(futures.get(0).get(),futures.get(1).get());
                assertEquals(List.of(200,409),responses.stream().map(HttpResponse::statusCode).sorted().toList());
                int winner=responses.getFirst().statusCode()==200 ? 0 : 1;
                String id=json.readTree(responses.get(winner).body()).path("userId").asText();
                String path="/admin/users/"+id;
                status(200,api.request(app,"PATCH",path+"/status","{\"status\":\"disabled\"}",admin,null));
                var login = Map.of("email", mails.get(winner), "password", STUDENT_PASSWORD);
                status(401, post(app, "login", login, null));
                assertTrue(api.sendCode(app,"register",mails.get(winner),null).body().contains("EMAIL_ACCOUNT_LIMIT"));
                status(409,api.sendCode(app,"register","new@example.test",null));
                quota(app,admin,0);
                assertTrue(api.request(app,"GET","/auth/config",null,null,null).body().contains("\"registrationOpen\":false"));
                quota(app,admin,2);
                int other=1-winner;
                api.token(api.register(app,"seat-"+other,mails.get(other),codes.get(other)));
                status(204,api.request(app,"DELETE",path,null,admin,null));
                status(401, post(app, "login", login, null));
                assertNull(db(app).queryForObject("SELECT email_verified_at FROM users WHERE id=?",String.class,id));
                api.token(api.register(app,"replacement",mails.get(winner),api.emailCode(app,mails.get(winner))));
            }
        }
    }

    @Test void oldSharedEmailHasOneRecoveryOwnerAndRevokesEverySession() throws Exception {
        var source=new SQLiteDataSource();
        source.setUrl("jdbc:sqlite:"+data.resolve("codesomething.db"));
        Flyway.configure().dataSource(source).target("28.1").load().migrate();
        var legacy=new JdbcTemplate(source);
        String hash=new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder().encode(STUDENT_PASSWORD);
        String email="shared@example.test";
        String verifiedOwner = "老一.$+";
        for(String name:List.of(verifiedOwner,"old-two"))
            legacy.update("INSERT INTO users(id,username,password_hash,email,role,status,created_at,updated_at) VALUES(?,?,?,?,'ROLE_STUDENT','active','then','then')",
                UUID.randomUUID().toString(),name,hash,email);
        try(var app=start("--cs.trial.quota-default=1")) {
            String admin=admin(app);
            assertEquals(2,json.readTree(api.request(app,"GET","/admin/registration",null,admin,null).body()).path("total").asInt());
            var first=api.login(app,verifiedOwner,STUDENT_PASSWORD);
            assertFalse(json.readTree(first.body()).path("emailVerified").asBoolean());
            var second=api.login(app,"old-two",STUDENT_PASSWORD);
            String a=api.token(first),b=api.token(second);
            var emailLogin = Map.of("email", "SHARED@example.test", "password", STUDENT_PASSWORD);
            var ambiguous = post(app, "login", emailLogin, null);
            status(409, ambiguous);
            var error = json.readTree(ambiguous.body());
            assertEquals("AMBIGUOUS_EMAIL", error.path("code").asText());
            assertTrue(error.path("message").asText().contains("请先使用用户名登录"));
            String cookie=first.headers().firstValue("Set-Cookie").orElseThrow().split(";")[0];
            var neutral=api.sendCode(app,"forgot-password","unknown@example.test",null);
            status(200,neutral);
            assertEquals(neutral.body(),api.sendCode(app,"forgot-password",email,null).body());
            assertNull(inbox(app).latest(email));
            status(200,api.sendCode(app,"verify-email",email,a));
            String code=api.captured(app,email);
            status(400,confirm(app,"verify-email",email,code,b));
            status(400,confirm(app,"forgot-password",email,code,null));
            status(200,confirm(app,"verify-email",email,code,a));
            status(409,api.sendCode(app,"verify-email",email,b));
            status(409,confirm(app,"verify-email",email,code,b));
            var filtered=json.readTree(api.request(app,"GET","/admin/users?emailVerified=true",null,admin,null).body());
            assertEquals(1,filtered.path("total").asInt());
            assertEquals(1,filtered.path("items").get(0).path("duplicate_email").asInt());
            // Advance the isolated persisted cooldown past the previous neutral request.
            db(app).update("UPDATE email_send_requests SET requested_at=requested_at-61 WHERE purpose='password_reset'");
            assertEquals(neutral.body(),api.sendCode(app,"forgot-password",email,null).body());
            var letter = inbox(app).latest(email);
            for (int i = 0; i < 100 && (letter == null || !letter.subject().contains("重置学员密码")); i++) {
                Thread.sleep(20);
                letter = inbox(app).latest(email);
            }
            assertNotNull(letter);
            assertTrue(letter.body().contains("学员用户名：" + verifiedOwner + "。"));
            assertFalse(neutral.body().contains(verifiedOwner));
            String reset=api.captured(app,email);
            status(200,confirm(app,"forgot-password",email,reset,null));
            status(400,confirm(app,"forgot-password",email,reset,null));
            status(401,api.request(app,"GET","/auth/me",null,a,null));
            status(401,api.request(app,"POST","/auth/refresh",null,null,cookie));
            status(200,api.request(app,"GET","/auth/me",null,b,null));
            var verifiedLogin = post(app, "login", Map.of("email", "SHARED@example.test", "password", "Changed-Password-123"), null);
            status(200, verifiedLogin);
            assertEquals(verifiedOwner, json.readTree(verifiedLogin.body()).path("username").asText());
        }
    }

    @Test void resetEligibilityAndAdminProtection() throws Exception {
        try(var app=start()) {
            String admin=admin(app);
            String neutral=api.sendCode(app,"forgot-password","nobody@example.test",null).body();
            db(app).update("UPDATE users SET email='admin@example.test',email_verified_at='test' WHERE id='admin'");
            for(String name:List.of("unverified","frozen","promoted","admin")) {
                String email=name+"@example.test";
                if(!name.equals("admin")) {
                    db(app).update("""
                        INSERT INTO users(id,username,email,password_hash,role,status,email_verified_at,created_at,updated_at)
                        VALUES(?,?,?,'fixture',?,?,?,'then','then')
                        """,UUID.randomUUID().toString(),name,email,name.equals("promoted")?"ROLE_ADMIN":"ROLE_STUDENT",
                        name.equals("frozen")?"disabled":"active",name.equals("unverified")?null:"then");
                }
                var response=api.sendCode(app,"forgot-password",email,null);
                status(200,response);
                assertEquals(neutral,response.body());
                assertNull(inbox(app).latest(email));
                status(400,confirm(app,"forgot-password",email,"000000",null));
            }
            status(403,api.sendCode(app,"verify-email","admin@example.test",admin));
            status(403,confirm(app,"verify-email","admin@example.test","000000",admin));
            status(200,api.login(app,"admin",ADMIN_PASSWORD));
        }
    }

    @Test void codesArePurposeBoundExpireRotateAndLimitIncorrectGuesses() throws Exception {
        try(var app=start()) {
            String email="code@example.test";
            String first=api.emailCode(app,email);
            String wrong=first.equals("000000")?"000001":"000000";
            for(int i=0;i<5;i++) status(400,api.register(app,"guess-"+i,email,wrong));
            status(400,api.register(app,"guess-last",email,first));
            status(429,api.sendCode(app,"register",email,null));
            db(app).update("UPDATE email_send_requests SET requested_at=requested_at-61");
            String expired=api.emailCode(app,email);
            db(app).update("UPDATE email_codes SET expires_at=0");
            status(400,api.register(app,"expired",email,expired));
            db(app).update("UPDATE email_send_requests SET requested_at=requested_at-61");
            String previous=api.emailCode(app,email);
            db(app).update("UPDATE email_send_requests SET requested_at=requested_at-61");
            String latest=api.emailCode(app,email);
            assertNotEquals(previous,latest);
            status(400,api.register(app,"rotated",email,previous));
            status(400,confirm(app,"forgot-password",email,latest,null));
            api.token(api.register(app,"rotate-ok",email,latest));
            status(200,api.sendCode(app,"forgot-password",email,null));
            for(int i=0;i<100 && !inbox(app).latest(email).body().contains("rotate-ok");i++) Thread.sleep(20);
            String reset=api.captured(app,email);
            status(400,api.register(app,"wrong-use","unused@example.test",reset));
        }
    }

    @Test void verificationAndRecoveryCodesCannotAuthorizeRegistrationOrEachOther() throws Exception {
        try(var app=start()) {
            String email="bound@example.test";
            String registration=api.emailCode(app,email);
            var learner=api.register(app,"one-student");
            String owner=json.readTree(learner.body()).path("userId").asText(), token=api.token(learner);
            db(app).update("UPDATE users SET email=NULL,email_verified_at=NULL WHERE id=?",owner);
            status(200,api.sendCode(app,"verify-email",email,token));
            String verification=api.captured(app,email);
            status(400,confirm(app,"verify-email",email,registration,token));
            status(400,api.register(app,"another",email,verification));
            status(200,confirm(app,"verify-email",email,verification,token));
            assertEquals(1, db(app).queryForObject("""
                SELECT count(*) FROM admin_audit_logs
                WHERE action='email_verified' AND target_type='user' AND target_id=? AND ip='127.0.0.1'
                """, Integer.class, owner));
            status(200,api.sendCode(app,"forgot-password",email,null));
            for(int i=0;i<100 && !inbox(app).latest(email).body().contains("one-student");i++) Thread.sleep(20);
            status(400,confirm(app,"forgot-password",email,registration,null));
            status(400,confirm(app,"forgot-password",email,verification,null));
            String reset=api.captured(app,email);
            String admin=admin(app);
            status(200,api.request(app,"PATCH","/admin/users/"+owner+"/role","{\"role\":\"ROLE_ADMIN\"}",admin,null));
            status(400,confirm(app,"forgot-password",email,reset,null));
            status(200,api.request(app,"PATCH","/admin/users/"+owner+"/role","{\"role\":\"ROLE_STUDENT\"}",admin,null));
            status(400,confirm(app,"forgot-password",email,reset,null));
        }
    }

    @Test void globalAndStudentSendLimitsAndForcedPasswordChange() throws Exception {
        try(var app=start()) {
            var learner=api.register(app,"mail-limit");
            String token=api.token(learner),id=json.readTree(learner.body()).path("userId").asText();
            db(app).update("UPDATE users SET email='',email_verified_at=NULL WHERE id=?",id);
            for(int i=0;i<8;i++) status(200,api.sendCode(app,"verify-email","new"+i+"@example.test",token));
            var limit=api.sendCode(app,"verify-email","ninth@example.test",token);
            status(429,limit);
            assertEquals("RATE_LIMIT",json.readTree(limit.body()).path("code").asText());
            db(app).update("UPDATE users SET password_change_required=1 WHERE id=?",id);
            status(403,api.sendCode(app,"verify-email","blocked@example.test",token));
            status(403,confirm(app,"verify-email","new7@example.test",api.captured(app,"new7@example.test"),token));
            for (int i=0;i<100;i++)
                db(app).update("INSERT INTO email_send_requests VALUES(?,'register',unixepoch())","site"+i+"@example.test");
            status(429,api.sendCode(app,"forgot-password","site-limit@example.test",null));
            assertNull(inbox(app).latest("site-limit@example.test"));
        }
    }

    @Test void trustedProxyKeepsClassroomLearnersInSeparateIpWindows() throws Exception {
        try(var app=start("--server.forward-headers-strategy=native",
                "--server.tomcat.remoteip.internal-proxies=127[.]0[.]0[.]1",
                "--server.tomcat.remoteip.remote-ip-header=X-Forwarded-For")) {
            var endpoint=java.net.URI.create("http://127.0.0.1:"+app.getEnvironment().getProperty("local.server.port")
                +"/api/v1/auth/forgot-password/code");
            try(var client=java.net.http.HttpClient.newHttpClient()) {
                for(int i=0;i<14;i++) {
                    // Simulate the sanitized header received from our trusted loopback test proxy.
                    var request=java.net.http.HttpRequest.newBuilder(endpoint)
                        .header("Content-Type","application/json")
                        .header("X-Forwarded-For",i==13 ? "192.0.2.20" : "192.0.2.10")
                        .POST(java.net.http.HttpRequest.BodyPublishers.ofString(
                            json.writeValueAsString(Map.of("email","classroom"+i+"@example.test")))).build();
                    var response=client.send(request,HttpResponse.BodyHandlers.ofString());
                    status(i==12 ? 429 : 200,response);
                    if (i==12) assertEquals("RATE_LIMIT",json.readTree(response.body()).path("code").asText());
                }
            }
        }
    }

    @Test void sourceAndAddressLimitsAreIndependent() throws Exception {
        try(var app=start()) {
            String email="limited@example.test";
            for(int i=0;i<8;i++) {
                status(200,api.sendCode(app,"forgot-password",email,null));
                db(app).update("UPDATE email_send_requests SET requested_at=requested_at-61");
            }
            status(429,api.sendCode(app,"forgot-password",email,null));
            for(int i=0;i<3;i++) status(200,api.sendCode(app,"forgot-password","unknown"+i+"@example.test",null));
            status(429,api.sendCode(app,"forgot-password","other@example.test",null));
            status(200,api.sendCode(app,"register","new@example.test",null));
        }
    }
}
