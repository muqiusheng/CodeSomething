"""Chromium end-to-end acceptance against EmailBrowserFixture and its private local inbox."""
import json
import os
import re
import time
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright

site = os.environ["CS_LANDING_URL"]
mailbox = os.environ["CS_QA_MAILBOX_URL"]
assert all(urlparse(url).hostname == "127.0.0.1" for url in (site, mailbox))
output = Path(os.environ["CS_EMAIL_OUTPUT"])
output.mkdir(parents=True, exist_ok=True)
report = []
suffix = str(time.time_ns())[-10:]
password = "Local-Example-Student-92"
username = "student_" + suffix
email = username + "@example.test"


def layouts(page, name, selector):
    for width, height in [(1440, 900), (390, 844)]:
        page.set_viewport_size({"width": width, "height": height})
        for mode in ["light", "dark"]:
            page.evaluate("theme => window.csAppearance.setTheme(theme)", mode)
            expect(page.locator("html")).to_have_attribute("data-theme", mode)
            expect(page.locator(selector).first).to_be_visible()
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (name, width)
            page.screenshot(path=output / f"{name}-{width}-{mode}.png", animations="disabled")
            report.append({"screen": name, "width": width, "height": height, "theme": mode})


def get_code(client, address, expected):
    for _ in range(60):
        mail = client.get(mailbox + "/mail/" + address,
                          headers={"Authorization": "Bearer " + os.environ["CS_QA_MAILBOX_KEY"]})
        if mail.ok and expected in mail.text():
            return re.search(r"\b[0-9]{6}\b", mail.text()).group()
        time.sleep(.1)
    raise AssertionError("Expected local email was not delivered")


def login(page, name, secret, destination):
    page.goto(site + "/login?redirect=" + destination)
    page.locator("[name=username]").fill(name)
    page.locator("[name=password]").fill(secret)
    page.locator("form [type=submit]").click()


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome", headless=True)
    def tab():
        context = browser.new_context()
        context.route("**/*", lambda route: route.continue_() if urlparse(route.request.url).hostname
                      in ("127.0.0.1", None) else route.abort())
        return context.new_page()

    page, admin, legacy = tab(), tab(), tab()
    client = pw.request.new_context()
    page.goto(site)
    layouts(page, "landing", "#intro-title")
    page.locator(".landing-header [data-register]").click()
    expect(page.locator("[name=email]")).to_be_visible()
    layouts(page, "register", "[name=code]")
    page.locator("[name=email]").fill(email)
    with page.expect_response(lambda r: r.url.endswith("/auth/register/code") and r.request.method == "POST") as sent:
        page.get_by_role("button", name="发送验证码").click()
    assert sent.value.status == 200
    expect(page.get_by_role("button", name=re.compile("秒后可重发"))).to_be_disabled()
    page.locator("[name=code]").fill(get_code(client, email, "注册学习账号"))
    page.locator("[name=username]").fill(username)
    page.locator("[name=password]").fill(password)
    with page.expect_response(lambda r: r.url.endswith("/auth/register") and r.request.method=="POST") as registration:
        page.locator("form [type=submit]").click()
    account = registration.value.json()
    assert account["emailVerified"]
    old_token = account["token"]
    expect(page).to_have_url(re.compile(r"/learn"))
    page.goto(site + "/")
    expect(page).to_have_url(re.compile(r"/learn"))

    guest = tab()
    guest.goto(site + "/register")
    guest.locator("[name=email]").fill(email.upper())
    guest.get_by_role("button", name="发送验证码").click()
    expect(guest.get_by_role("alert")).to_contain_text("每个邮箱仅限注册")
    layouts(guest, "duplicate", "[role=alert]")

    login(admin, "admin", os.environ["CS_LANDING_TEST_ADMIN_PASSWORD"], "/admin/users")
    admin.get_by_role("button", name="注册与试用名额").click()
    dialog = admin.get_by_role("dialog")
    expect(dialog.locator("[name=total]")).to_be_visible()
    dialog.locator("[name=total]").fill("0")
    dialog.get_by_role("button", name="保存名额").click()
    expect(dialog).to_contain_text("暂停注册")
    assert dialog.locator(".admin-form p, .admin-form small").count() == 0
    layouts(admin, "quota", "[name=total]")
    guest.reload()
    expect(guest.get_by_role("alert")).to_contain_text("暂停注册")
    expect(guest.locator("form [type=submit]")).to_be_disabled()
    expect(guest.get_by_role("button",name="发送验证码")).to_be_disabled()
    layouts(guest, "paused", "[role=alert]")
    dialog.locator("[name=total]").fill("50")
    dialog.get_by_role("button", name="保存名额").click()
    expect(dialog).to_contain_text("开放注册")
    admin.keyboard.press("Escape")
    admin.locator("[name=emailVerified]").select_option("true")
    row = admin.get_by_role("row").filter(has_text=username)
    expect(row).to_contain_text("已验证")
    row.get_by_role("button", name=re.compile("查看档案")).click()
    expect(admin.locator(".admin-facts")).to_contain_text(email)
    layouts(admin, "profile", ".admin-facts")

    admin.goto(site + "/admin/runners")
    mail_section = admin.locator(".admin-mail")
    expect(mail_section).to_contain_text("本机捕获")
    expect(mail_section).to_contain_text("近 24 小时失败")
    mail_section.get_by_label("测试收件邮箱").fill("admin-test@example.test")
    with admin.expect_response(lambda r: r.url.endswith("/system/mail-test") and r.request.method == "POST") as tested:
        mail_section.get_by_role("button", name="发送测试邮件").click()
    assert tested.value.json() == {"status": "captured"}
    expect(mail_section.get_by_role("status")).to_contain_text("测试邮件已在本机捕获。")
    layouts(admin, "mail", ".admin-mail")

    login(legacy, "legacy-0", password, "/settings%23account")
    card = legacy.locator("#account")
    expect(card).to_contain_text("未验证")
    layouts(legacy, "verify", "#account input[name=email]")
    legacy_email = "legacy_"+suffix+"@example.test"
    card.locator("[name=email]").fill(legacy_email)
    card.get_by_role("button",name="发送验证邮件").click()
    card.locator("[name=code]").fill(get_code(client,legacy_email,"验证学员邮箱"))
    card.get_by_role("button",name="验证邮箱", exact=True).click()
    expect(card).to_contain_text("已验证")
    expect(card).to_contain_text(legacy_email)

    guest.goto(site + "/login")
    guest.get_by_role("link", name="忘记密码？").click()
    layouts(guest, "reset", "[name=newPassword]")
    guest.locator("[name=email]").fill(email)
    guest.get_by_role("button", name="发送验证码").click()
    expect(guest.get_by_role("status")).to_contain_text("如果该邮箱")
    guest.locator("[name=code]").fill(get_code(client,email,username))
    guest.locator("[name=newPassword]").fill("New-Password-Once-29")
    guest.locator("form [type=submit]").click()
    expect(guest.get_by_role("status")).to_contain_text("密码已重置")
    assert client.get(site+"/api/v1/auth/me",headers={"Authorization":"Bearer "+old_token}).status==401
    assert page.context.request.post(site+"/api/v1/auth/refresh").status==401
    login(guest,username,"New-Password-Once-29","/settings")
    expect(guest.locator("#account")).to_contain_text("已验证")
    browser.close()
    client.dispose()
(output/"results.json").write_text(json.dumps(report, ensure_ascii=False, indent=2),encoding="utf-8")
print(f"{len(report)} Chromium layout checks and all email-account flows passed.")
