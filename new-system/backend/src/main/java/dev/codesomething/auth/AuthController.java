package dev.codesomething.auth;

import dev.codesomething.api.ApiException;
import jakarta.servlet.http.*;
import java.time.Duration;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {
    private static final String COOKIE = "__Secure-cs-refresh";
    private final AuthService auth;
    private final boolean enabled;
    AuthController(AuthService auth, @Value("${cs.public}") boolean enabled) {
        this.auth = auth;
        this.enabled = enabled;
    }

    record Login(String username, String password) {}
    record Registration(String username, String password, String email, String code) {}
    record PasswordChange(String currentPassword, String newPassword) {}
    record SessionResponse(String userId, String username, String email, String role, boolean passwordChangeRequired,
                           boolean emailVerified, String token, int expiresIn) {}

    @GetMapping("/config")
    Map<String, Boolean> config() { return Map.of("enabled", enabled, "registrationOpen", enabled && auth.quota().registrationOpen()); }

    @GetMapping("/session")
    ResponseEntity<Map<String, ?>> sessionStatus(@CookieValue(name = COOKIE, required = false) String refresh) {
        String role = enabled ? auth.sessionRole(refresh) : null;
        Map<String, ?> status = role == null ? Map.of("enabled", enabled) : Map.of("enabled", true, "role", role);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(status);
    }

    @PostMapping(value = "/login", consumes = MediaType.APPLICATION_JSON_VALUE)
    SessionResponse login(@RequestBody Login login, HttpServletRequest request, HttpServletResponse response) {
        requireEnabled();
        return session(auth.login(login.username(), login.password(), request.getRemoteAddr()), response);
    }

    @PostMapping(value = "/register", consumes = MediaType.APPLICATION_JSON_VALUE)
    SessionResponse register(@RequestBody Registration registration, HttpServletResponse response) {
        requireEnabled();
        return session(auth.register(registration.username(), registration.password(), registration.email(), registration.code()), response);
    }

    record EmailRequest(String email) {}
    record CodeInput(String email, String code, String newPassword) {}

    @PostMapping("/register/code")
    Map<String,String> registrationCode(@RequestBody EmailRequest body) {
        requireEnabled();
        auth.sendRegistration(body.email());
        return Map.of("message","注册验证码已发送。");
    }

    @PostMapping("/forgot-password/code")
    Map<String,String> resetCode(@RequestBody EmailRequest body) {
        requireEnabled();
        auth.sendReset(body.email());
        return Map.of("message","如果该邮箱已关联并验证学员账号，重置验证码已发送至该邮箱。");
    }

    @PostMapping("/forgot-password")
    Map<String,Boolean> reset(@RequestBody CodeInput body,HttpServletRequest request) {
        requireEnabled();
        auth.confirmReset(body.email(),body.code(),body.newPassword(),request.getRemoteAddr());
        return Map.of("success",true);
    }

    @PostMapping("/verify-email/code")
    Map<String,String> verifyCode(@RequestBody EmailRequest body,HttpServletRequest request) {
        requireEnabled();
        auth.sendVerification(principal(request).user().userId(),body.email());
        return Map.of("message","邮箱验证码已发送。");
    }

    @PostMapping("/verify-email")
    AuthService.User verify(@RequestBody CodeInput body,HttpServletRequest request) {
        requireEnabled();
        return auth.verify(principal(request).user().userId(),body.email(),body.code(),request.getRemoteAddr());
    }

    @PostMapping("/refresh")
    SessionResponse refresh(@CookieValue(name = COOKIE, required = false) String refresh, HttpServletResponse response) {
        requireEnabled();
        return session(auth.refresh(refresh), response);
    }

    @PostMapping("/logout")
    Map<String, Boolean> logout(HttpServletRequest request, HttpServletResponse response) {
        auth.logout(principal(request));
        cookie(response, "", 0);
        return Map.of("success", true);
    }

    @GetMapping("/me")
    AuthService.User me(HttpServletRequest request) { return principal(request).user(); }

    @PostMapping(value = "/password", consumes = MediaType.APPLICATION_JSON_VALUE)
    SessionResponse changePassword(@RequestBody PasswordChange change, HttpServletRequest request, HttpServletResponse response) {
        return session(auth.changePassword(principal(request), change.currentPassword(), change.newPassword(), request.getRemoteAddr()), response);
    }

    private static SessionResponse session(AuthService.Session session, HttpServletResponse response) {
        cookie(response, session.refreshToken(), AuthService.REFRESH_SECONDS);
        var user = session.user();
        return new SessionResponse(user.userId(), user.username(), user.email(), user.role(), user.passwordChangeRequired(), user.emailVerified(), session.token(), AuthService.ACCESS_SECONDS);
    }

    private static void cookie(HttpServletResponse response, String value, int age) {
        response.addHeader(HttpHeaders.SET_COOKIE, ResponseCookie.from(COOKIE, value)
            .httpOnly(true).secure(true).sameSite("Lax").path("/api/v1/auth").maxAge(Duration.ofSeconds(age)).build().toString());
    }

    private void requireEnabled() {
        if (!enabled) throw new ApiException(HttpStatus.NOT_FOUND, "AUTH_DISABLED", "此服务使用本机学习模式。", Map.of());
    }

    public static AuthService.Principal principal(HttpServletRequest request) {
        if (request.getAttribute(PublicAccessFilter.PRINCIPAL) instanceof AuthService.Principal principal) return principal;
        throw AuthService.unauthorized();
    }
}
