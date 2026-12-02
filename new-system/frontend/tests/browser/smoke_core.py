"""Six Chromium journeys exercised at desktop and narrow viewport widths."""

import re
import secrets
from urllib.parse import quote

from playwright.sync_api import expect, sync_playwright


STUDENT_PASSWORD = "Smoke-Student-" + secrets.token_urlsafe(16)
COURSE = "/school/database-systems"


def button(page, name):
    return page.get_by_role("button", name=name, exact=isinstance(name, str))


def link(page, name):
    return page.get_by_role("link", name=name, exact=isinstance(name, str))


def heading(page, name):
    return page.get_by_role("heading", name=name, exact=isinstance(name, str))


def follow_new_tab(page, anchor, path):
    expect(anchor).to_have_attribute("target", "_blank")
    with page.expect_popup() as popup:
        anchor.click()
    opened = popup.value
    expect(opened).to_have_url(re.compile(re.escape(path) + r"(?:[#?].*)?$"))
    return opened


def close_intro(page):
    # First-time guidance is separate from the six smoke journeys.
    intro = button(page, re.compile("跳过导览|直接开始学习"))
    if intro.is_visible():
        intro.click()
        expect(intro).to_be_hidden()


def login(page, origin, name, password, destination="/learn"):
    page.goto(origin + "/login?redirect=" + quote(destination, safe=""))
    expect(page.get_by_role("tab", name="邮箱登录")).to_have_attribute("aria-selected", "true")
    if "@" not in name:
        page.get_by_role("tab", name="使用用户名登录").click()
    page.locator("[name=email]" if "@" in name else "[name=username]").fill(name)
    page.locator("[name=password]").fill(password)
    page.locator("form button[type=submit]").click()
    expect(page).to_have_url(origin + destination)


def guest_home(page, origin):
    page.goto(origin)
    expect(page.locator("#intro-title")).to_contain_text("完成课内实验")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.locator(".landing-appearance summary").click()
    picker = page.locator("#landing-palette")
    expect(picker.locator("option")).to_have_count(9)
    palettes = picker.locator("option").evaluate_all("options => options.map(option => option.value)")
    assert len(set(palettes)) == 9
    for palette in palettes:
        picker.select_option(palette)
        expect(page.locator("html")).to_have_attribute("data-palette", palette)
    page.keyboard.press("Escape")
    for attribute, path, field in (("login", "/login", "email"), ("register", "/register", "code")):
        tab = follow_new_tab(page, page.locator(f".landing-header [data-{attribute}]"), path)
        expect(tab.locator(f"[name={field}]")).to_be_visible()
        tab.close()
    expect(page).to_have_url(origin + "/")


def account_security(page, origin, legacy_name, email, mail_code):
    login(page, origin, legacy_name, "Local-Example-Student-92", "/settings#account")
    card = page.locator("#account")
    expect(heading(card, "账号与邮箱安全")).to_be_visible()
    security_status = card.locator(".section-heading").get_by_role("status")
    expect(security_status).to_have_text("未验证")
    card.locator("[name=email]").fill(email)
    with page.expect_response(lambda r: r.request.method == "POST"
                              and r.url.endswith("/auth/verify-email/code")) as sent:
        button(card, "发送验证邮件").click()
    assert sent.value.ok, sent.value.status
    card.locator("[name=code]").fill(mail_code(email))
    button(card, "验证邮箱").click()
    expect(security_status).to_have_text("已验证")
    expect(card).to_contain_text(email)
    page.context.clear_cookies()
    page.evaluate("localStorage.clear()")
    login(page, origin, email, "Local-Example-Student-92")
    expect(heading(page, "课内课程与实验进度")).to_be_visible()


def school_lab(page, origin):
    expect(heading(page, "课内课程与实验进度")).to_be_visible()
    close_intro(page)
    link(heading(page, "课内课程与实验进度").locator(".."), "数据库原理").click()
    lab_path = COURSE + "/lab-02-ddl-tables"
    lab = page.locator(f'a[href="{lab_path}"]')
    workbench = follow_new_tab(page, lab, lab_path)
    question = workbench.locator("#school-question")
    expect(question).to_be_visible()
    close_intro(workbench)
    # Select another question and inspect the workbench's preloaded reference table.
    first_question = question.inner_text()
    button(workbench, "下一题").click()
    expect(question).not_to_have_text(first_question)
    table = workbench.locator(".school-table-specs details").first
    table.locator("summary").click()
    expect(table.get_by_role("table")).to_contain_text("Sno")
    sql = "CREATE TABLE student (Sno CHAR(8));"
    editor = workbench.locator(".sql-practice-editor .monaco-editor [role=textbox]")
    editor.press("Control+a")
    workbench.keyboard.insert_text(sql)
    workbench.locator(".sql-practice-tools details summary").click()
    with workbench.expect_response(lambda r: r.request.method == "POST"
                                   and r.url.endswith("/labs/lab-02-ddl-tables/save")) as saved:
        button(workbench, "保存（有未保存修改）").click()
    assert saved.value.ok, saved.value.status
    assert saved.value.json()["drafts"]["q02-student"] == sql
    expect(workbench.get_by_text("草稿已保存。", exact=True)).to_be_visible()
    with workbench.expect_response(lambda r: r.request.method == "POST"
                                   and r.url.endswith("/api/v1/bookmarks")) as bookmark:
        button(workbench, re.compile("^收藏")).click()
    assert bookmark.value.ok, bookmark.value.status
    expect(button(workbench, re.compile("^已收藏"))).to_have_attribute("aria-pressed", "true")
    # The saved bookmark pins the question, while an unqualified lab URL opens its first unfinished question.
    workbench.goto(origin + "/bookmarks")
    reopened = follow_new_tab(workbench, link(workbench, "打开原位置"), lab_path)
    expect(reopened.locator("#school-question")).to_contain_text("创建 student")
    expect(reopened.locator(".sql-practice-editor .view-lines")).to_contain_text("CREATE TABLE")
    expect(reopened.locator(".sql-practice-editor .view-lines")).to_contain_text("CHAR(8)")
    expect(button(reopened, re.compile("^已收藏"))).to_have_attribute("aria-pressed", "true")
    reopened.reload()
    expect(reopened.locator(".sql-practice-editor .view-lines")).to_contain_text("CHAR(8)")


def school_exam(page, origin):
    page.goto(origin + "/school")
    page.get_by_role("tab", name="考试冲刺备考").click()
    link(page, "进入备考大厅").click()
    expect(heading(page, "考试冲刺备考")).to_be_visible()
    exam_path = COURSE + "/exams/exam-mock-01"
    exam = follow_new_tab(page, page.locator(f'a[href="{exam_path}"]').filter(has_text="开始作答"), exam_path)
    button(exam, "开始答题").click()
    expect(exam.get_by_label("剩余时间")).to_be_visible()
    choices = exam.locator(".exam-option input")
    choices.first.check()
    expect(choices.first).to_be_checked()
    link(exam, "返回备考大厅").click()
    button(exam, "交卷并查看成绩").click()
    expect(exam).to_have_url(re.compile("/attempts/"))
    expect(heading(exam, "逐题复盘")).to_be_visible()
    link(exam, "打开错题本").click()
    expect(heading(exam, "错题回顾与重练")).to_be_visible()
    exam.locator("select[name=type]").select_option("choice")
    item = exam.locator(".exam-review-list article").first
    button(item, "单题重做").click()
    item.locator(".exam-option input").first.check()
    with exam.expect_response(lambda r: r.request.method == "POST"
                              and "/mistakes/" in r.url and r.url.endswith("/check")) as retry:
        item.locator(".exam-self-check button").click()
    assert retry.value.ok, retry.value.status
    expect(item.locator(".exam-screen .exam-feedback")).to_be_visible()


def website_path(page):
    expect(heading(page, "课内课程与实验进度")).to_be_visible()
    close_intro(page)
    if button(page, "打开导航").is_visible():
        button(page, "打开导航").click()
    path = follow_new_tab(page, link(page, "课外探索"), "/path")
    expect(heading(path, "从零做网站")).to_be_visible()
    close_intro(path)
    stages = path.locator(".website-roadmap").get_by_role("link")
    expect(stages).to_have_count(3)
    for number, stage in enumerate(stages.all(), 1):
        stage.click()
        expect(path.locator(f"#website-stage-section-{number}")).to_be_visible()
        expect(path).to_have_url(re.compile(f"#website-stage-section-{number}$"))
    lesson = path.locator(".website-start-cta")
    first_lesson = follow_new_tab(path, lesson, "/learn/web-basics")
    expect(first_lesson.locator("main h1")).to_be_visible()
    first_lesson.close()
    chapter = link(path, "进入 Java 请求练习")
    workbench = follow_new_tab(path, chapter, "/learn/http-json/1.1/workspace")
    expect(workbench.locator("main h1")).to_be_visible()
    close_intro(workbench)
    if button(workbench, "代码编写").is_visible():
        button(workbench, "代码编写").click()
    web = button(workbench, "网页直接写")
    local = button(workbench, "本地 IDEA")
    expect(web).to_have_attribute("aria-pressed", "true")
    expect(workbench.locator(".monaco-editor").first).to_be_visible()
    local.click()
    expect(local).to_have_attribute("aria-pressed", "true")
    web.click()
    expect(web).to_have_attribute("aria-pressed", "true")
    expect(workbench.locator(".monaco-editor").first).to_be_visible()


def admin_console(page, origin, password):
    login(page, origin, "admin", password, "/admin/overview")
    expect(heading(page, "管理控制台")).to_be_visible()
    expect(page.get_by_role("region", name="核心运营指标")).to_be_visible()
    expect(heading(page, "学习活动趋势")).to_be_visible()
    for name, path in (("用户管理", "/admin/users"), ("评测作业", "/admin/submissions")):
        if button(page, "打开导航").is_visible():
            button(page, "打开导航").click()
        link(page, name).click()
        expect(page).to_have_url(origin + path)
        expect(heading(page, name)).to_be_visible()


def run(origin, inbox, mailbox_key, admin_password, width, height):
    passed, failed = 0, 0
    expect.set_options(timeout=12000)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="chrome")
        print(f"Chrome {browser.version} at {width}x{height}", flush=True)
        client = playwright.request.new_context()

        def mail_code(address):
            mail = client.get(inbox + "/mail/" + address,
                              headers={"Authorization": "Bearer " + mailbox_key})
            assert mail.ok, f"Local inbox returned {mail.status}"
            return re.search(r"\b[0-9]{6}\b", mail.text()).group()

        cases = (
            ("visitor homepage", lambda p: guest_home(p, origin), False),
            ("email login and account security", lambda p: account_security(
                p, origin, "legacy-0", "security@example.test", mail_code), False),
            ("school homepage and SQL lab", lambda p: school_lab(p, origin), True),
            ("mock exam and mistake retry", lambda p: school_exam(p, origin), True),
            ("website route and coding modes", website_path, True),
            ("admin dashboard", lambda p: admin_console(p, origin, admin_password), False),
        )
        for index, (name, flow, needs_student) in enumerate(cases):
            context = browser.new_context(viewport={"width": width, "height": height},
                                          reduced_motion="reduce", service_workers="block")
            context.set_default_timeout(12000)
            context.route(re.compile(r"^https?://"), lambda route: route.continue_()
                          if route.request.url.startswith(origin + "/") else route.abort())
            page = context.new_page()
            try:
                if needs_student:
                    student = f"smoke_{index}"
                    email = student + "@example.test"
                    auth = origin + "/api/v1/auth"
                    assert client.post(auth + "/register/code", data={"email": email}).ok
                    # Register through the real API and keep its session cookie in this test's browser.
                    assert context.request.post(auth + "/register", data={
                        "email": email, "code": mail_code(email),
                        "username": student, "password": STUDENT_PASSWORD,
                    }).ok
                    page.goto(origin + "/learn")
                flow(page)
                passed += 1
                print(f"PASS {width} {name}", flush=True)
            except Exception as exc:
                failed += 1
                print(f"FAIL {width} {name} ({page.url})", flush=True)
                print(str(exc).split("\nAria snapshot:", 1)[0], flush=True)
            finally:
                context.close()
        client.dispose()
        browser.close()
    return passed, failed
