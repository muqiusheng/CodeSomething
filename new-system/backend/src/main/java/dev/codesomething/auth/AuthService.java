package dev.codesomething.auth;

import com.nimbusds.jose.*;
import com.nimbusds.jose.crypto.*;
import com.nimbusds.jwt.*;
import dev.codesomething.api.ApiException;
import dev.codesomething.media.MediaService;
import dev.codesomething.storage.LearningDataSource;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.DependsOn;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.JdbcTransactionManager;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

@Service
@DependsOn("flyway")
public class AuthService {
    public static final String ADMIN = "ROLE_ADMIN";
    public static final String STUDENT = "ROLE_STUDENT";
    static final int ACCESS_SECONDS = 7200;
    static final int REFRESH_SECONDS = 14 * 86400;
    private static final String ISSUER = "codesomething";
    private static final SecureRandom RANDOM = new SecureRandom();

    public record User(String userId, String username, String email, String role, boolean passwordChangeRequired,
                       boolean emailVerified, String avatarUrl) {
        public boolean admin() { return ADMIN.equals(role); }
    }
    record Account(User user, String hash, String status, int failures, long lockedUntil) {}
    record Session(User user, String token, String refreshToken) {}
    public record Principal(User user, String sessionId) {}

    private final JdbcTemplate jdbc;
    private final TransactionTemplate transactions;
    private final MediaService media;
    private final BCryptPasswordEncoder passwords = new BCryptPasswordEncoder(12);
    private final byte[] signingKey;
    private final String dummyHash;
    private final EmailCodes codes;
    private final VerificationMail mail;
    private final EmailDomainCheck emailDomains;
    private static final org.slf4j.Logger LOG = org.slf4j.LoggerFactory.getLogger(AuthService.class);
    private final ArrayDeque<Instant> mailFailures = new ArrayDeque<>();
    private final SlidingWindow mailTestSends = new SlidingWindow(5, Duration.ofMinutes(10));
    private final SlidingWindow mailTestGlobal = new SlidingWindow(20, Duration.ofMinutes(10));

    public record MailHealth(String mode, boolean configured, String from, String target, int recentFailures24h) {}
    private final SlidingWindow accountSends = new SlidingWindow(8, java.time.Duration.ofHours(1));
    private final SlidingWindow accountChecks = new SlidingWindow(20, java.time.Duration.ofMinutes(10));
    private final java.util.concurrent.ExecutorService resetMail = new java.util.concurrent.ThreadPoolExecutor(
        1, 1, 0L, java.util.concurrent.TimeUnit.SECONDS, new java.util.concurrent.ArrayBlockingQueue<>(100),
        Thread.ofPlatform().daemon().name("reset-mail").factory());
    public record Quota(int used, int total, int remaining, boolean registrationOpen) {}

    @jakarta.annotation.PreDestroy
    void stopMail() { resetMail.shutdownNow(); }

    public AuthService(LearningDataSource storage,
                       @Value("${cs.public}") boolean publicMode,
                       @Value("${cs.runner.mode}") String runnerMode,
                       @Value("${cs.auth.initial-password}") String initialPassword,
                       @Value("${cs.auth.jwt-secret}") String secret,
                       VerificationMail mail, EmailDomainCheck emailDomains,
                       @Value("${cs.trial.quota-default}") int defaultQuota, MediaService media) {
        jdbc = new JdbcTemplate(storage.primary());
        transactions = new TransactionTemplate(new JdbcTransactionManager(storage.primary()));
        this.mail = mail;
        this.emailDomains = emailDomains;
        this.media = media;
        if (!publicMode) {
            if (jdbc.queryForObject("SELECT count(*) FROM users", Integer.class) != 0)
                throw new IllegalStateException("This database requires CS_PUBLIC=true");
            codes = null;
            signingKey = null;
            dummyHash = null;
            return;
        }
        if (!"docker_only".equals(runnerMode)) throw new IllegalStateException("CS_PUBLIC requires CS_RUNNER_MODE=docker_only");
        signingKey = decodeSigningKey(secret);
        codes = new EmailCodes(jdbc, signingKey);
        if (defaultQuota < 0) throw new IllegalArgumentException("Negative default registration quota");
        jdbc.update("""
            INSERT OR IGNORE INTO registration_settings(singleton,quota)
            SELECT 1,max(?,count(*)) FROM users WHERE role='ROLE_STUDENT' AND deleted_at IS NULL
            """,defaultQuota);
        dummyHash = passwords.encode(randomToken());
        if (account("id", "admin") == null) {
            validatePassword(initialPassword);
            String now = Instant.now().toString();
            jdbc.update("""
                INSERT INTO users(id,username,password_hash,role,status,created_at,updated_at)
                VALUES('admin','admin',?,?,'active',?,?)
                """, passwords.encode(initialPassword), ADMIN, now, now);
        }
        jdbc.update("DELETE FROM user_tokens WHERE expires_at <= ?", now());
    }

    private static byte[] decodeSigningKey(String secret) {
        String requirement = "CS_JWT_SECRET requires at least 32 random bytes, Base64 encoded";
        byte[] key;
        try {
            key = Base64.getDecoder().decode(secret);
        } catch (IllegalArgumentException e) {
            throw new IllegalStateException(requirement);
        }
        var distinct = new BitSet(256);
        for (byte value : key) distinct.set(Byte.toUnsignedInt(value));
        if (key.length < 32 || distinct.cardinality() < 16) throw new IllegalStateException(requirement);
        return key;
    }

    Account account(String field, String value) {
        return accounts(field, value).stream().findFirst().orElse(null);
    }

    private List<Account> accounts(String field, String value) {
        String query = switch (field) {
            case "id" -> "SELECT * FROM users WHERE id=? AND deleted_at IS NULL";
            case "username" -> "SELECT * FROM users WHERE username=? AND deleted_at IS NULL";
            case "email" -> """
                SELECT * FROM users WHERE email COLLATE NOCASE=? AND deleted_at IS NULL
                ORDER BY email_verified_at IS NOT NULL DESC LIMIT 2
                """;
            default -> throw new IllegalArgumentException("Invalid account lookup");
        };
        return jdbc.query(query, (r, i) -> new Account(
            readUser(r),
            r.getString("password_hash"), r.getString("status"), r.getInt("failed_logins"), r.getLong("locked_until")),
            value);
    }

    private static User readUser(java.sql.ResultSet row) throws java.sql.SQLException {
        return new User(row.getString("id"), row.getString("username"), row.getString("email"), row.getString("role"),
            row.getInt("password_change_required") != 0, row.getString("email_verified_at") != null,
            MediaService.url(row.getString("avatar_asset_id")));
    }

    private Account loginAccount(String identifier) {
        if (identifier.indexOf('@') < 0) return account("username", identifier);

        var matches = accounts("email", identifier);
        if (matches.isEmpty()) return null;
        Account first = matches.getFirst();
        if (matches.size() == 1 || (first.user().emailVerified() && !matches.get(1).user().emailVerified())) return first;
        throw new ApiException(HttpStatus.CONFLICT, "AMBIGUOUS_EMAIL",
            "该邮箱关联了多个历史账号，无法确定唯一已验证账号。请先使用用户名登录并在设置中完成邮箱验证。", Map.of());
    }

    synchronized Session login(String rawIdentifier, String password, String ip) {
        String identifier = rawIdentifier == null ? "" : rawIdentifier.strip();
        if (identifier.isEmpty() || identifier.length() > 254 || password == null || password.getBytes(StandardCharsets.UTF_8).length > 72)
            throw unauthorized();
        Account account = loginAccount(identifier);
        boolean active = account != null && "active".equals(account.status());
        boolean matches = passwords.matches(password, active ? account.hash() : dummyHash);
        if (!active) throw unauthorized();
        if (account.lockedUntil() > now()) throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "ACCOUNT_LOCKED", "登录次数过多，请在15分钟后重试。", Map.of());
        if (!matches) {
            int failures = account.lockedUntil() == 0 ? account.failures() + 1 : 1;
            jdbc.update("UPDATE users SET failed_logins=?,locked_until=? WHERE id=?", failures, failures >= 5 ? now() + 900 : 0, account.user().userId());
            if (failures >= 5) audit(null, "account_locked", "user", account.user().userId(), "连续5次密码失败", ip);
            throw unauthorized();
        }
        jdbc.update("UPDATE users SET failed_logins=0,locked_until=0 WHERE id=?", account.user().userId());
        return issue(account.user());
    }

    public Quota quota() {
        return quota(jdbc);
    }

    public Quota quota(JdbcTemplate database) {
        return database.queryForObject("""
            SELECT coalesce((SELECT quota FROM registration_settings WHERE singleton=1),0) AS quota,
                   count(*) AS used FROM users WHERE role='ROLE_STUDENT' AND deleted_at IS NULL
            """,(r,i)-> {
                int total = r.getInt("quota"), used = r.getInt("used");
                return new Quota(used,total,Math.max(total-used,0),used<total);
            });
    }

    public Quota changeQuota(User actor, Integer total, String ip) {
        if (!actor.admin()) throw accountManagementDenied("仅管理员可调整名额。");
        if (total == null || total < 0) throw ApiException.invalid("total","试用名额须为非负整数。");
        return transactions.execute(tx -> {
            jdbc.update("UPDATE registration_settings SET quota=? WHERE singleton=1",total);
            audit(actor.userId(),"trial_quota_updated","registration","1","total="+total,ip);
            return quota();
        });
    }

    private static ApiException occupied() {
        return new ApiException(HttpStatus.CONFLICT,"EMAIL_ACCOUNT_LIMIT","此邮箱已注册账号，每个邮箱仅限注册 1 个账号。",Map.of());
    }

    private void available(String email) {
        if (jdbc.queryForObject("SELECT count(*) FROM users WHERE email=? AND deleted_at IS NULL",Integer.class,email)>0) throw occupied();
        if (!quota().registrationOpen()) throw new ApiException(HttpStatus.CONFLICT,"REGISTRATION_PAUSED","试用名额已满，暂停注册。",Map.of());
    }

    void sendRegistration(String raw) {
        String email = EmailCodes.address(raw);
        emailDomains.requireRoute(email);
        deliver(transactions.execute(tx -> {
            available(email);
            return codes.issue(codes.reserveSend(email, EmailCodes.REGISTER), null);
        }));
    }

    Session register(String rawUsername, String password, String raw, String code) {
        String username = registrationUsername(rawUsername);
        String email = EmailCodes.address(raw);
        validatePassword(password);
        String hash = passwords.encode(password);
        var result = transactions.execute(tx -> {
            available(email);
            if (jdbc.queryForObject("SELECT count(*) FROM users WHERE username=?",Integer.class,username)>0)
                throw new ApiException(HttpStatus.CONFLICT,"ACCOUNT_EXISTS","该用户名已被使用。",Map.of());
            if (!codes.consume(EmailCodes.REGISTER,email,null,code)) return null;
            String id = UUID.randomUUID().toString(), created = Instant.now().toString();
            jdbc.update("""
                INSERT INTO users(id,username,email,password_hash,role,status,created_at,updated_at,email_verified_at)
                VALUES(?,?,?,?,?,'active',?,?,?)
                """,id,username,email,hash,STUDENT,created,created,created);
            return issue(new User(id,username,email,STUDENT,false,true,null));
        });
        // Failed guesses must commit their attempt counter before reporting the error.
        if (result == null) throw EmailCodes.invalid();
        return result;
    }

    private static String registrationUsername(String raw) {
        String username = raw == null ? "" : raw.strip();
        int length = username.codePointCount(0, username.length());
        if (length < 2 || length > 32 || username.codePoints().anyMatch(AuthService::disallowedUsernameCharacter))
            throw ApiException.invalid("username", "用户名须为2至32个字符，支持中英文、数字及常见可见符号，不能包含@、空格或其他不可见字符。");
        return username;
    }

    private static boolean disallowedUsernameCharacter(int character) {
        if (character == '@' || Character.isWhitespace(character) || Character.isSpaceChar(character)) return true;
        return switch (Character.getType(character)) {
            case Character.CONTROL, Character.FORMAT, Character.SURROGATE, Character.PRIVATE_USE, Character.UNASSIGNED -> true;
            default -> false;
        };
    }

    private User resetTarget(String email) {
        var ids = jdbc.queryForList("""
            SELECT id FROM users WHERE email=? AND role='ROLE_STUDENT' AND status='active'
              AND deleted_at IS NULL AND email_verified_at IS NOT NULL
            """,String.class,email);
        return ids.isEmpty() ? null : requireAccount(ids.getFirst());
    }

    void sendReset(String raw) {
        String email = EmailCodes.address(raw);
        emailDomains.requireRoute(email);
        var delivery = transactions.execute(tx -> {
            var reservation = codes.reserveSend(email, EmailCodes.RESET);
            User user = resetTarget(email);
            return user == null ? null : codes.issue(reservation, user);
        });
        if (delivery != null) {
            try {
                resetMail.execute(() -> { try { deliver(delivery); } catch (ApiException ignored) { /* logged by deliver */ } });
            } catch (java.util.concurrent.RejectedExecutionException full) { invalidateDelivery(delivery, full); }
        }
    }

    synchronized void confirmReset(String raw, String code, String password, String ip) {
        String email = EmailCodes.address(raw);
        validatePassword(password);
        if (!accountChecks.allow("reset:"+email)) throw EmailCodes.limited();
        String hash = passwords.encode(password);
        boolean ok = transactions.execute(tx -> {
            User user = resetTarget(email);
            if (user == null || !codes.consume(EmailCodes.RESET,email,user.userId(),code)) return false;
            setPassword(user.userId(),hash,false);
            audit(null,"password_reset_self","user",user.userId(),"",ip);
            return true;
        });
        if (!ok) throw EmailCodes.invalid();
    }

    private User verificationTarget(String id, String email) {
        var account = account("id",id);
        if (account == null || !"active".equals(account.status())) throw unauthorized();
        var user = account.user();
        if (!STUDENT.equals(user.role()) || user.passwordChangeRequired())
            throw new ApiException(HttpStatus.FORBIDDEN,"STUDENT_REQUIRED","仅已完成改密的学员可验证邮箱。",Map.of());
        if (user.emailVerified()) throw ApiException.invalid("email","邮箱已经验证。");
        boolean hasEmail = user.email() != null && !user.email().isBlank();
        if (hasEmail && !user.email().equalsIgnoreCase(email))
            throw ApiException.invalid("email","请验证当前账号的邮箱。");
        String condition = hasEmail ? " AND email_verified_at IS NOT NULL" : "";
        if (jdbc.queryForObject("SELECT count(*) FROM users WHERE email=? AND id<>? AND deleted_at IS NULL"+condition,Integer.class,email,id)>0)
            throw occupied();
        return user;
    }

    void sendVerification(String id, String raw) {
        String email = EmailCodes.address(raw);
        emailDomains.requireRoute(email);
        deliver(transactions.execute(tx -> {
            var user = verificationTarget(id,email);
            var reservation = codes.reserveSend(email, EmailCodes.VERIFY);
            if (!accountSends.allow(id)) throw EmailCodes.limited();
            return codes.issue(reservation, user);
        }));
    }

    User verify(String id,String raw,String code,String ip) {
        String email = EmailCodes.address(raw);
        if (!accountChecks.allow("verify:"+id)) throw EmailCodes.limited();
        var result = transactions.execute(tx -> {
            verificationTarget(id,email);
            if (!codes.consume(EmailCodes.VERIFY,email,id,code)) return null;
            String at = Instant.now().toString();
            jdbc.update("UPDATE users SET email=?,email_verified_at=?,updated_at=? WHERE id=?",email,at,at,id);
            jdbc.update("UPDATE email_codes SET consumed=1 WHERE purpose='register' AND email=? AND consumed=0",email);
            audit(null, "email_verified", "user", id, "", ip);
            return requireAccount(id);
        });
        if (result == null) throw EmailCodes.invalid();
        return result;
    }

    private void deliver(EmailCodes.Delivery delivery) {
        try { mail.deliver(delivery.letter()); }
        catch (Exception e) {
            invalidateDelivery(delivery, e);
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,"MAIL_UNAVAILABLE","邮件暂时无法发送，请稍后重试。",Map.of());
        }
    }

    private void invalidateDelivery(EmailCodes.Delivery delivery, Exception failure) {
        recordMailFailure(delivery.reservation().purpose(), failure);
        try {
            transactions.executeWithoutResult(tx -> codes.invalidate(delivery));
        } finally {
            if (failure instanceof InterruptedException) Thread.currentThread().interrupt();
        }
    }

    private String recordMailFailure(String purpose, Exception failure) {
        String diagnostic = VerificationMail.diagnostic(failure);
        synchronized (mailFailures) {
            Instant now = Instant.now();
            pruneMailFailures(now);
            mailFailures.addLast(now);
        }
        LOG.warn("Mail delivery failed: purpose={} mode={} exception={} reason={}", purpose, mail.settings().mode(),
            failure.getClass().getSimpleName(), diagnostic);
        return diagnostic;
    }

    private void pruneMailFailures(Instant now) {
        Instant cutoff = now.minus(Duration.ofDays(1));
        while (!mailFailures.isEmpty() && !mailFailures.getFirst().isAfter(cutoff)) mailFailures.removeFirst();
    }

    public MailHealth mailHealth() {
        var settings = mail.settings();
        synchronized (mailFailures) {
            pruneMailFailures(Instant.now());
            return new MailHealth(settings.mode(), settings.configured(), settings.from(), settings.target(), mailFailures.size());
        }
    }

    public Map<String, String> sendMailTest(User actor, String raw, String ip) {
        if (!actor.admin()) throw accountManagementDenied("仅管理员可发送测试邮件。");
        String email = EmailCodes.address(raw);
        if (!mailTestSends.allow(actor.userId()) || !mailTestGlobal.allow("all")) throw EmailCodes.limited();
        try {
            mail.deliver(new VerificationMail.Letter(email, "码起步邮件配置测试",
                "这是一封由码起步管理后台发送的测试邮件。收到此邮件表示收件成功。如非本人操作请忽略。"));
        } catch (Exception failure) {
            String diagnostic = recordMailFailure("mail_test", failure);
            if (failure instanceof InterruptedException) Thread.currentThread().interrupt();
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "MAIL_UNAVAILABLE", diagnostic, Map.of());
        }
        String mode = mail.settings().mode();
        audit(actor.userId(), "mail_test_sent", "mail", null, mode, ip);
        return Map.of("status", "capture".equals(mode) ? "captured" : "sent");
    }

    private Session issue(User user) {
        String id = UUID.randomUUID().toString(), refresh = randomToken();
        jdbc.update("INSERT INTO user_tokens(id,user_id,refresh_token_hash,expires_at) VALUES(?,?,?,?)",
            id, user.userId(), digest(refresh), now() + REFRESH_SECONDS);
        return new Session(user, jwt(user, id), refresh);
    }

    String sessionRole(String token) {
        if (token == null || token.length() != 43) return null;
        return jdbc.queryForList("""
            SELECT u.role FROM user_tokens t JOIN users u ON u.id=t.user_id
            WHERE t.refresh_token_hash=? AND t.revoked=0 AND t.expires_at>? AND u.status='active'
            """, String.class, digest(token), now()).stream().findFirst().orElse(null);
    }

    synchronized Session refresh(String token) {
        if (token == null || token.length() != 43) throw unauthorized();
        return transactions.execute(status -> {
            var rows = jdbc.queryForList("SELECT id,user_id FROM user_tokens WHERE refresh_token_hash=? AND revoked=0 AND expires_at>?", digest(token), now());
            if (rows.isEmpty()) throw unauthorized();
            var session = rows.getFirst();
            Account account = account("id", (String) session.get("user_id"));
            if (account == null || !"active".equals(account.status())) throw unauthorized();
            jdbc.update("UPDATE user_tokens SET revoked=1 WHERE id=?", session.get("id"));
            return issue(account.user());
        });
    }

    synchronized void logout(Principal principal) {
        jdbc.update("UPDATE user_tokens SET revoked=1 WHERE id=?", principal.sessionId());
    }

    synchronized Session changePassword(Principal principal, String current, String next, String ip) {
        validatePassword(next);
        Account account = account("id", principal.user().userId());
        if (current == null || current.getBytes(StandardCharsets.UTF_8).length > 72 || !passwords.matches(current, account.hash())) throw unauthorized();
        if (passwords.matches(next, account.hash())) throw ApiException.invalid("newPassword", "新密码须与当前密码不同。");
        String hash = passwords.encode(next);
        return transactions.execute(status -> {
            setPassword(account.user().userId(), hash, false);
            if (account.user().admin()) audit(account.user().userId(), "password_changed", "user", account.user().userId(), "", ip);
            return issue(account("id", account.user().userId()).user());
        });
    }

    public synchronized String resetPassword(User actor, String id, String supplied, String ip) {
        if (actor.userId().equals(id) || "admin".equals(id)) throw ApiException.invalid("id", "此账号须通过本人修改密码。");
        String temporary = supplied == null ? randomToken() : supplied;
        validatePassword(temporary);
        String hash = passwords.encode(temporary);
        return transactions.execute(status -> {
            requireManageableAccount(actor, id);
            setPassword(id, hash, true);
            audit(actor.userId(), "password_reset", "user", id, "", ip);
            return temporary;
        });
    }

    private void setPassword(String id, String hash, boolean requireChange) {
        jdbc.update("UPDATE users SET password_hash=?,password_change_required=?,failed_logins=0,locked_until=0,updated_at=? WHERE id=?",
            hash, requireChange ? 1 : 0, Instant.now().toString(), id);
        revoke(id);
    }

    public synchronized void updateAccount(User actor, String id, String field, String value, String ip) {
        if (actor.userId().equals(id) || "admin".equals(id))
            throw ApiException.invalid("id", "当前账号和初始管理员的角色与状态受保护。");
        String query = switch (field) {
            case "status" -> {
                if (!Set.of("active", "disabled").contains(value == null ? "" : value)) throw ApiException.invalid(field, "账号状态无效。");
                yield "UPDATE users SET status=?,updated_at=? WHERE id=?";
            }
            case "role" -> {
                if (!"admin".equals(actor.userId()))
                    throw accountManagementDenied("仅初始管理员可以变更账号角色。");
                if (!Set.of(STUDENT, ADMIN).contains(value == null ? "" : value)) throw ApiException.invalid(field, "角色无效。");
                yield "UPDATE users SET role=?,updated_at=? WHERE id=?";
            }
            default -> throw new IllegalArgumentException("Invalid account update");
        };
        transactions.executeWithoutResult(status -> {
            requireManageableAccount(actor, id);
            jdbc.update(query, value, Instant.now().toString(), id);
            revoke(id);
            audit(actor.userId(), "user_" + field, "user", id, value, ip);
        });
    }

    public synchronized void deleteAccount(User actor, String id, String ip, Runnable stopLearningJobs) {
        if (actor.userId().equals(id) || "admin".equals(id))
            throw ApiException.invalid("id", "当前账号和初始管理员不可删除。");
        transactions.executeWithoutResult(status -> {
            Account current = account("id", actor.userId());
            if (current == null || !"active".equals(current.status()) || !current.user().admin())
                throw accountManagementDenied("仅管理员可以删除账号。");
            requireManageableAccount(current.user(), id);
            String deletedAt = Instant.now().toString();
            deleteAvatar(id, avatarId(id));
            jdbc.update("DELETE FROM email_send_requests WHERE purpose='register' AND email=(SELECT email FROM users WHERE id=?)",id);
            jdbc.update("""
                UPDATE users SET username='deleted:' || id,email=NULL,email_verified_at=NULL,password_hash='',status='disabled',
                    last_seen_at=NULL,password_change_required=0,avatar_asset_id=NULL,avatar_updated_at=?,deleted_at=?,updated_at=?
                WHERE id=?
                """, deletedAt, deletedAt, deletedAt, id);
            jdbc.update("UPDATE email_codes SET consumed=1 WHERE user_id=?",id);
            jdbc.update("DELETE FROM user_tokens WHERE user_id=?", id);
            jdbc.update("DELETE FROM user_activity_hourly WHERE user_id=?", id);
            jdbc.update("UPDATE invitation_codes SET status='disabled' WHERE created_by=?", id);
            audit(actor.userId(), "user_deleted", "user", id, "", ip);
            stopLearningJobs.run();
        });
    }

    User updateAvatar(String id, MediaService.Image image) {
        return transactions.execute(status -> {
            String previous = avatarId(id);
            String replacement = image == null ? null : media.save("avatar", id, image).id();
            if (jdbc.update("UPDATE users SET avatar_asset_id=?,avatar_updated_at=? WHERE id=? AND status='active' AND deleted_at IS NULL",
                replacement, Instant.now().toString(), id) != 1) throw unauthorized();
            deleteAvatar(id, previous);
            return requireAccount(id);
        });
    }

    private String avatarId(String id) {
        return jdbc.queryForObject("SELECT avatar_asset_id FROM users WHERE id=?", String.class, id);
    }

    private void deleteAvatar(String owner, String asset) {
        if (asset != null) jdbc.update("DELETE FROM media_assets WHERE id=? AND kind='avatar' AND owner_id=?", asset, owner);
    }

    private void requireManageableAccount(User actor, String id) {
        if (requireAccount(id).admin() && !"admin".equals(actor.userId()))
            throw accountManagementDenied("仅初始管理员可以管理其他管理员账号。");
    }

    private static ApiException accountManagementDenied(String message) {
        return new ApiException(HttpStatus.FORBIDDEN, "ADMIN_ROLE_REQUIRED", message, Map.of());
    }

    private void revoke(String id) {
        jdbc.update("UPDATE user_tokens SET revoked=1 WHERE user_id=?", id);
        jdbc.update("UPDATE email_codes SET consumed=1 WHERE user_id=? AND consumed=0",id);
    }

    public synchronized String invite(User actor, int maxUses, int hours, String note, String ip) {
        if (maxUses < 1 || maxUses > 100 || hours < 1 || hours > 720)
            throw ApiException.invalid("invitation", "使用次数须为1至100次，有效期须为1至720小时。");
        String label=note==null?"":note.strip();
        if (label.length()>200 || label.indexOf(0)>=0) throw ApiException.invalid("note","备注最多200个字符。");
        return transactions.execute(status -> {
            String code;
            String hash;
            long expiresAt = now() + hours * 3600L;
            do {
                code = randomToken().substring(0, 8);
                hash = digest(code);
            } while (jdbc.update("""
                INSERT INTO invitation_codes(code,created_by,max_uses,expires_at,note) VALUES(?,?,?,?,?)
                ON CONFLICT(code) DO NOTHING
                """, hash, actor.userId(), maxUses, expiresAt,label) == 0);
            audit(actor.userId(), "invite_created", "invitation", hash.substring(0, 12), "maxUses=" + maxUses, ip);
            return code;
        });
    }

    public synchronized void revokeInvitation(User actor,String id,String ip) {
        transactions.executeWithoutResult(status->{
            var matches=jdbc.queryForList("SELECT code FROM invitation_codes WHERE substr(code,1,12)=?",String.class,id);
            if (matches.size()!=1) throw new ApiException(HttpStatus.NOT_FOUND,"INVITATION_NOT_FOUND","邀请码不存在。",Map.of());
            if (jdbc.update("UPDATE invitation_codes SET status='revoked' WHERE code=? AND status='active'",matches.getFirst())>0)
                audit(actor.userId(),"invite_revoked","invitation",id,"",ip);
        });
    }

    public User requireAccount(String id) {
        Account account = account("id", id);
        if (account == null) throw new ApiException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "账号不存在。", Map.of());
        return account.user();
    }

    public void audit(String admin, String action, String type, String target, String details, String ip) {
        jdbc.update("INSERT INTO admin_audit_logs VALUES(?,?,?,?,?,?,?,?)", UUID.randomUUID().toString(),
            admin, action, type, target, details, ip, Instant.now().toString());
    }

    Principal authenticate(String bearer) {
        if (bearer == null || !bearer.startsWith("Bearer ") || bearer.length() > 4096) throw unauthorized();
        JWTClaimsSet claims;
        try {
            SignedJWT jwt = SignedJWT.parse(bearer.substring(7));
            if (!JWSAlgorithm.HS256.equals(jwt.getHeader().getAlgorithm()) || !jwt.verify(new MACVerifier(signingKey))) throw unauthorized();
            claims = jwt.getJWTClaimsSet();
        } catch (java.text.ParseException | JOSEException e) { throw unauthorized(); }
        Date expires = claims.getExpirationTime();
        if (!ISSUER.equals(claims.getIssuer()) || expires == null || !expires.toInstant().isAfter(Instant.now())) throw unauthorized();
        String id = claims.getSubject(), session = claims.getJWTID();
        if (id == null || session == null) throw unauthorized();
        return jdbc.query("""
            SELECT u.* FROM user_tokens t JOIN users u ON t.user_id=u.id
            WHERE t.id=? AND u.id=? AND t.revoked=0 AND t.expires_at>? AND u.status='active'
            """, (r, i) -> new Principal(readUser(r), session), session, id, now())
            .stream().findFirst().orElseThrow(AuthService::unauthorized);
    }

    void seen(String id) {
        Instant now = Instant.now();
        Instant hour=now.truncatedTo(java.time.temporal.ChronoUnit.HOURS);
        Instant recent=now.minusSeconds(60);
        int updated=jdbc.update("UPDATE users SET last_seen_at=? WHERE id=? AND (last_seen_at IS NULL OR last_seen_at<?)",
            now.toString(),id,(recent.isBefore(hour)?hour:recent).toString());
        if(updated>0) jdbc.update("INSERT OR IGNORE INTO user_activity_hourly(user_id,hour) VALUES(?,?)",
            id,hour.toString());
    }

    @org.springframework.scheduling.annotation.Scheduled(fixedDelay=86_400_000, initialDelay=86_400_000)
    void purgeSessions() {
        jdbc.update("DELETE FROM email_codes WHERE expires_at<=?",now());
        jdbc.update("DELETE FROM email_send_requests WHERE requested_at<=?",now()-3600);
        jdbc.update("DELETE FROM user_tokens WHERE expires_at<=?", now());
        jdbc.update("DELETE FROM user_activity_hourly WHERE hour<?", Instant.now().minusSeconds(30L*86400).toString());
    }

    private String jwt(User user, String session) {
        try {
            var claims = new JWTClaimsSet.Builder().issuer(ISSUER).subject(user.userId()).jwtID(session)
                .claim("userId", user.userId()).claim("username", user.username()).claim("role", user.role())
                .issueTime(Date.from(Instant.now())).expirationTime(Date.from(Instant.now().plusSeconds(ACCESS_SECONDS))).build();
            var jwt = new SignedJWT(new JWSHeader(JWSAlgorithm.HS256), claims);
            jwt.sign(new MACSigner(signingKey));
            return jwt.serialize();
        } catch (JOSEException e) { throw new IllegalStateException("Cannot sign access token", e); }
    }

    static ApiException unauthorized() {
        return new ApiException(HttpStatus.UNAUTHORIZED, "AUTH_REQUIRED", "登录信息无效或已过期。", Map.of());
    }

    private static void validatePassword(String password) {
        if (password == null || password.codePointCount(0, password.length()) < 9
            || password.getBytes(StandardCharsets.UTF_8).length > 72 || password.isBlank())
            throw ApiException.invalid("password", "密码至少9个字符、最多72字节，且不能全为空白。");
    }

    private static long now() { return Instant.now().getEpochSecond(); }
    private static String randomToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }
    private static String digest(String token) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8))); }
        catch (NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }
}
