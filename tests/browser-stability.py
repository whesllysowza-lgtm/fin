"""Chromium regression against a Vite server configured for https://example.invalid."""
import base64
import json
import os
import time
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright, expect

app_url = os.environ.get("FIN_AUDIT_URL", "http://127.0.0.1:3001").rstrip("/")
parsed_app = urlparse(app_url)
assert parsed_app.scheme == "http" and parsed_app.hostname in {"localhost", "127.0.0.1"}, "Use a local audit server"

user = {"id":"98423079-5104-4a21-b64c-00ac7b743f12", "email":"auditoria@example.invalid","role":"authenticated",
        "user_metadata":{"name":"Auditoria"},"app_metadata":{}}
expires = int(time.time()) + 3600
def b64(value):
    return base64.urlsafe_b64encode(json.dumps(value).encode()).rstrip(b'=').decode()
token = b64({"alg":"HS256","typ":"JWT"})+"."+b64({"sub":user["id"],"exp":expires})+".test"
session={"access_token":token,"refresh_token":"test","expires_at":expires,"expires_in":3600,"token_type":"bearer","user":user}
draft_key="finance-state-draft:"+user["id"]
month="Dezembro 2026"
remote={"user_id":user["id"],"updated_at":"2026-12-08T00:00:00.000Z",
    "payload":{"currentMonth":month,"people":["Wesly","Perfil B"],"origins":["CARTÃO","DESPESAS SIMPLES"],"expenses":["FATURA","ACADEMIA"],
    "entries":[{"id":1,"person":"Wesly","origin":"CARTÃO","expense":"FATURA","value":25,"purchaseDate":"2026-11-26"},
               {"id":2,"person":"Perfil B","origin":"CARTÃO","expense":"FATURA","value":50}],
    "archivedMonths":[],"archivedData":{},"summaries":{month:{"salary":300,"expenses":75,"card":75}},
    "hiddenExpensesByMonth":{},"paidExpenses":{},"indicatorSettings":{},
    "palette":{"primary":"#38a9e8","background":"#f0f9ff","card":"#d9f1ff","text":"#12344d"},
    "appIcon":"finance-wallet","alertEmail":"","selectedPerson":"Wesly","reminderTime":"09:00","reminderDay":5,
    "boldText":False,"reminderEnabled":False,"billingCycleMigrationVersion":3}}

months, history, held = {}, [], []
state={"hold_next":False,"hold_history":False,"writes":0,"archive_attempts":0}
def mock(route):
    req=route.request
    url=urlparse(req.url)
    query=parse_qs(url.query)
    method=req.method
    sent=req.post_data_json
    cors={"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"GET,OPTIONS,POST,PATCH"}
    def reply(data, status=200):
        route.fulfill(status=status,json=data,headers=cors)
    if method=="OPTIONS":
        reply({})
        return
    if url.path=="/auth/v1/user":
        reply(user)
    elif url.path.endswith("/finance_state"):
        if method=="GET":
            reply([remote])
        elif method in ("PATCH","POST"):
            assert query["updated_at"][0] == "eq."+remote["updated_at"]
            state["writes"]+=1
            remote.update(sent)
            if state["hold_next"]:
                state["hold_next"]=False
                held.append((route,dict(remote)))
            else:
                reply({"updated_at":remote["updated_at"]})
        else:
            reply([],400)
    elif url.path.endswith("/finance_month_snapshots"):
        if method=="GET":
            key=query["month"][0][3:]
            reply([months[key]] if key in months else [])
        elif method=="POST":
            months[sent["month"]]=sent
            reply({})
        elif method=="PATCH":
            key=query["month"][0][3:]
            months[key].update(sent)
            reply({"source_updated_at":sent["source_updated_at"]})
    elif url.path.endswith("/finance_month_snapshot_history"):
        if method=="GET":
            revision=query["source_updated_at"][0][3:]
            reply([row for row in history if row["source_updated_at"]==revision])
        elif method=="POST":
            state["archive_attempts"]+=1
            if state["hold_history"]:
                reply({"message":"synthetic archive outage"},503)
            else:
                history.extend(sent)
                reply({})
    else:
        reply([])

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get("FIN_CHROMIUM_PATH"))
    context=browser.new_context(service_workers="block")
    context.route("**/*", lambda route: route.continue_() if route.request.url.startswith(app_url + "/") else route.abort())
    context.route("https://example.invalid/**", mock)
    init="localStorage.getItem('sb-example-auth-token') || localStorage.setItem('sb-example-auth-token',"+json.dumps(json.dumps(session))+");"
    context.add_init_script(init + """
window.auditVoice = { speech: [], starts: 0, mic: null, speaking: false, overlaps: 0, failNext: false };
window.SpeechRecognition = class {
    start() {
        if (window.auditVoice.speaking) window.auditVoice.overlaps++;
        window.auditVoice.starts++;
        window.auditVoice.mic = this;
    }
    abort() { if (window.auditVoice.mic === this) window.auditVoice.mic = null; this.onend?.(); }
};
window.speechSynthesis.getVoices = () => [];
window.speechSynthesis.speak = utterance => {
    if (window.auditVoice.mic) window.auditVoice.overlaps++;
    window.auditVoice.speaking = true;
    window.auditVoice.speech.push(utterance.text);
    setTimeout(() => {
        window.auditVoice.speaking = false;
        if (window.auditVoice.failNext) {
            window.auditVoice.failNext = false;
            utterance.onerror?.();
        } else utterance.onend?.();
    }, 150);
};
window.speechSynthesis.cancel = () => { window.auditVoice.speaking = false; };
""")
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto(app_url + "/",wait_until="domcontentloaded")
    expect(page.get_by_role("button",name="Abrir assistente Batata")).to_be_visible(timeout=15000)
    page.wait_for_function("auditVoice.speech.some(s => s.includes('Auditoria'))")
    page.get_by_role("button",name="Abrir assistente Batata").click()
    page.get_by_role("button",name="Usar microfone").click()
    page.wait_for_function("auditVoice.starts === 1")
    page.evaluate("auditVoice.mic.onresult({results:[[{transcript:'qual é o total da minha fatura?'}]]})")
    expect(page.get_by_text("somente a sua parte da fatura",exact=False)).to_contain_text("25,00")
    page.wait_for_function("auditVoice.starts >= 2 && auditVoice.speech.some(s => s.includes('25,00'))")
    for turn, greeting, expected in ((2, "Bom dia Batata", "Bom dia!"),
                                     (3, "Boa tarde Batata", "Boa tarde!"),
                                     (4, "Boa noite Batata", "Boa noite!")):
        page.evaluate("(text) => auditVoice.mic.onresult({results:[[{transcript:text}]]})", greeting)
        page.wait_for_function("(prefix) => auditVoice.speech.some(text => text.startsWith(prefix))", arg=expected)
        page.wait_for_function("(count) => auditVoice.starts === count && !!auditVoice.mic", arg=turn+1)
    page.evaluate("auditVoice.mic.onresult({results:[[{transcript:'Quanto o Perfil B gastou?'}]]})")
    expect(page.get_by_text("despesas pessoais são",exact=False)).to_contain_text("50,00")
    page.wait_for_function("auditVoice.starts === 6")
    page.evaluate("auditVoice.mic.onerror({error:'network'})")
    page.wait_for_function("auditVoice.starts === 7")
    page.evaluate("auditVoice.failNext = true; auditVoice.mic.onresult({results:[[{transcript:'Oi Batata'}]]})")
    expect(page.get_by_text("Não foi possível falar.",exact=False)).to_be_visible()
    page.wait_for_function("auditVoice.starts === 8")
    assert page.evaluate("auditVoice.overlaps") == 0
    page.get_by_role("button",name="Parar microfone").click()
    page.wait_for_function("auditVoice.mic === null")
    starts=page.evaluate("auditVoice.starts")
    page.wait_for_timeout(1000)
    assert page.evaluate("auditVoice.starts") == starts
    page.get_by_role("button",name="Fechar",exact=True).click()
    button = page.get_by_role("button",name="Abrir assistente Batata")
    box = button.bounding_box()
    assert box and box["width"] == box["height"] == 36, box
    print("Voice: consecutive turns, three salutations, individual finance, audio isolation, error recovery and explicit stop passed")

    synced = page.get_by_role("button", name="Conectado · tocar para sincronizar")
    def toggle_bold():
        page.get_by_role("button",name="Abrir menu").click()
        page.get_by_role("button",name="Alternar texto em negrito").click()
        page.get_by_role("button",name="Fechar menu").click()
    state["hold_next"]=True
    toggle_bold()
    for i in range(40):
        if held:
            break
        page.wait_for_timeout(50)
    assert held and state["writes"]==1, state
    toggle_bold()
    page.wait_for_timeout(550)
    assert state["writes"]==1, state
    route, payload=held.pop()
    route.fulfill(json={"updated_at":payload["updated_at"]},headers={"access-control-allow-origin":"*"})
    expect(synced).to_be_visible(timeout=10000)
    assert state["writes"]==2 and remote["payload"]["boldText"] is False, (state,remote)
    assert page.evaluate("(k) => localStorage.getItem(k)",draft_key) is None
    print("Sync: newer local snapshot drains after a delayed CAS write")

    state["hold_history"]=True
    toggle_bold()
    for i in range(40):
        if state["writes"]==3 and state["archive_attempts"]>=3:
            break
        page.wait_for_timeout(50)
    assert state["writes"]==3 and page.evaluate("(k) => !!localStorage.getItem(k)",draft_key)
    state["hold_history"]=False
    page.reload(wait_until="domcontentloaded")
    expect(synced).to_be_visible(timeout=10000)
    assert state["writes"]==3, state
    assert page.evaluate("(k) => localStorage.getItem(k)",draft_key) is None
    assert any(row["source_updated_at"]==remote["updated_at"] for row in history)
    print("Sync: failed monthly history retries after reload without rewriting the main revision")

    # Let the regular form drive a financial write, then cross the calendar boundary.
    def nav(name):
        page.get_by_role("button", name="Abrir menu").click()
        page.get_by_role("navigation").get_by_role("button", name=name, exact=True).click()

    nav("Registro")
    for field, option in (("Pessoa","Wesly"),("Origem","Cartão"),("Despesa","Fatura")):
        page.get_by_role("combobox",name=field).click()
        page.get_by_role("option",name=option,exact=True).click()
    form = page.locator("form").filter(has=page.get_by_role("button",name="Registrar",exact=True))
    form.locator("input[type=date]").fill("2026-11-26")
    form.get_by_placeholder("R$ 0,00").fill("15,34")
    page.evaluate("""(key) => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function(name, value) {
        if (name === key) throw new DOMException('Synthetic quota exceeded', 'QuotaExceededError');
        return original.call(this, name, value);
      };
      window.restoreStorage = () => { Storage.prototype.setItem = original; };
    }""", draft_key)
    form.get_by_role("button",name="Registrar",exact=True).click()
    page.wait_for_function("auditVoice.speech.some(text => text.includes('não conseguiu confirmar a gravação'))")
    assert state["writes"] == 3
    assert not page.evaluate("auditVoice.speech.some(text => text.startsWith('Registro adicionado no aparelho'))")
    page.evaluate("restoreStorage()")
    form.get_by_role("button",name="Registrar",exact=True).click()
    expect(synced).to_be_visible(timeout=10000)
    page.wait_for_function("auditVoice.speech.some(text => text.startsWith('Registro adicionado no aparelho') && text.includes('15,34'))")
    assert state["writes"] == 4, state
    assert remote["payload"]["summaries"][month]["card"] == 90.34
    assert any(e["value"] == 15.34 for e in remote["payload"]["entries"])

    page.get_by_role("button", name="Configurações", exact=True).click()
    settings = page.get_by_role("dialog", name="Configurações")
    settings.get_by_role("button", name="Backup", exact=True).click()
    settings.get_by_role("button", name="Começar novo mês", exact=True).click()
    page.get_by_role("dialog", name="Começar um novo mês?").get_by_role("button", name="Começar novo mês", exact=True).click()
    expect(synced).to_be_visible(timeout=10000)
    assert state["writes"] == 5, state
    assert remote["payload"]["currentMonth"] == "Janeiro 2027"
    assert remote["payload"]["entries"] == []
    assert any(e["value"] == 15.34 for e in remote["payload"]["archivedData"][month])
    assert not errors, errors
    print("Finance: form saves exact cents in the selected month and preserves December through January")
