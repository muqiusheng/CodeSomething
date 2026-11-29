package dev.codesomething.auth;

import dev.codesomething.api.ApiException;
import jakarta.mail.internet.AddressException;
import jakarta.mail.internet.InternetAddress;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.Instant;
import java.util.*;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;

final class EmailCodes {
    static final String REGISTER = "register", RESET = "password_reset", VERIFY = "verify_email";
    record Reservation(long rowId, String email, String purpose, long requestedAt) {}
    record Delivery(String id, Reservation reservation, VerificationMail.Letter letter) {}
    private final JdbcTemplate db;
    private final byte[] key;
    private final SecureRandom random = new SecureRandom();

    EmailCodes(JdbcTemplate db, byte[] key) { this.db = db; this.key = key; }

    static String address(String raw) {
        String email = raw == null ? "" : raw.strip();
        String label = "[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?";
        String atom = "[a-zA-Z0-9!#$%&'*+/=?^_`{}|~-]+";
        if (email.length() > 254 || email.indexOf('@') > 64 ||
                !email.matches(atom + "(?:\\." + atom + ")*@" + label + "(?:\\." + label + ")+"))
            throw ApiException.invalid("email", "请输入有效邮箱。");
        try { new InternetAddress(email, true).validate(); }
        catch (AddressException e) { throw ApiException.invalid("email", "请输入有效邮箱。"); }
        return email.toLowerCase(Locale.ROOT);
    }

    // Called inside the same IMMEDIATE transaction as eligibility checks and issuance.
    Reservation reserveSend(String email, String purpose) {
        long now = Instant.now().getEpochSecond();
        if (db.queryForObject("SELECT count(*) FROM email_send_requests WHERE email=? AND purpose=? AND requested_at>?", Integer.class, email, purpose, now-60) > 0
            || db.queryForObject("SELECT count(*) FROM email_send_requests WHERE email=? AND requested_at>?", Integer.class, email, now-3600) >= 8
            || db.queryForObject("SELECT count(*) FROM email_send_requests WHERE requested_at>?", Integer.class, now-60) >= 100)
            throw limited();
        long rowId = db.queryForObject("INSERT INTO email_send_requests VALUES(?,?,?) RETURNING rowid",
            Long.class, email, purpose, now);
        return new Reservation(rowId, email, purpose, now);
    }

    void invalidate(Delivery delivery) {
        db.update("UPDATE email_codes SET consumed=1 WHERE id=?", delivery.id());
        var reservation = delivery.reservation();
        if (!RESET.equals(reservation.purpose())) {
            // Keep this attempt in the global and hourly budgets. Only release the resend cooldown.
            db.update("UPDATE email_send_requests SET purpose=? WHERE rowid=? AND purpose=? AND email=? AND requested_at=?",
                reservation.purpose() + "_failed", reservation.rowId(), reservation.purpose(),
                reservation.email(), reservation.requestedAt());
        }
    }

    Delivery issue(Reservation reservation, AuthService.User user) {
        String purpose = reservation.purpose(), email = reservation.email();
        String userId = user == null ? null : user.userId();
        String id = UUID.randomUUID().toString();
        long now = Instant.now().getEpochSecond();
        // An old code must stay unusable even if the random generator repeats a value.
        var recent = db.queryForList("SELECT id,mac FROM email_codes WHERE email=? AND expires_at>?",email,now);
        String code;
        do {
            code = String.format(Locale.ROOT,"%06d",random.nextInt(1_000_000));
        } while (matchesRecent(recent,code));
        db.update("UPDATE email_codes SET consumed=1 WHERE purpose=? AND email=? AND user_id IS ? AND consumed=0", purpose,email,userId);
        db.update("INSERT INTO email_codes(id,purpose,email,user_id,mac,issued_at,expires_at) VALUES(?,?,?,?,?,?,?)",
            id, purpose, email, userId, HexFormat.of().formatHex(mac(id, code)), now, now+600);
        String subject = switch (purpose) {
            case REGISTER -> "注册学习账号";
            case RESET -> "重置学员密码";
            case VERIFY -> "验证学员邮箱";
            default -> throw new IllegalArgumentException();
        };
        String body = "您好！\n\n您正在使用码起步" + subject + "。\n"
            + (RESET.equals(purpose) ? "学员用户名：" + user.username() + "。\n" : "")
            + "验证码： " + code + "\n\n验证码在 10 分钟内有效，请勿分享。如非本人操作请忽略。\n\n码起步";
        return new Delivery(id, reservation, new VerificationMail.Letter(email, "码起步 · " + subject, body));
    }

    boolean consume(String purpose, String email, String userId, String code) {
        long now = Instant.now().getEpochSecond();
        var rows = db.queryForList("SELECT id,mac FROM email_codes WHERE purpose=? AND email=? AND user_id IS ? AND consumed=0 AND attempts<5 AND expires_at>?",
            purpose, email, userId, now);
        if (rows.isEmpty()) return false;
        var row = rows.getFirst();
        String id = (String)row.get("id");
        if (code == null || !code.matches("[0-9]{6}") || !MessageDigest.isEqual(mac(id,code), HexFormat.of().parseHex((String)row.get("mac")))) {
            db.update("UPDATE email_codes SET attempts=attempts+1, consumed=(attempts>=4) WHERE id=?",id);
            return false;
        }
        return db.update("UPDATE email_codes SET consumed=1 WHERE id=? AND consumed=0 AND expires_at>?",id,now)==1;
    }

    private boolean matchesRecent(List<Map<String,Object>> recent,String code) {
        for (var row : recent) {
            if (MessageDigest.isEqual(mac((String)row.get("id"),code),HexFormat.of().parseHex((String)row.get("mac"))))
                return true;
        }
        return false;
    }

    private byte[] mac(String id, String code) {
        try {
            var mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key,"HmacSHA256"));
            return mac.doFinal(("email-code/v1/"+id+"/"+code).getBytes(StandardCharsets.UTF_8));
        } catch (GeneralSecurityException e) { throw new IllegalStateException(e); }
    }

    static ApiException invalid() { return ApiException.invalid("code","验证码无效或已过期。"); }
    static ApiException limited() { return new ApiException(HttpStatus.TOO_MANY_REQUESTS,"RATE_LIMIT","操作频率过高，请稍后再试。",Map.of()); }
}
