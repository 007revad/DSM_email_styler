Ext.namespace("SYNO.SDS.EmailStyler");

// -----------------------------------------------------------------
// App entry point
// -----------------------------------------------------------------
Ext.define("SYNO.SDS._ThirdParty.App.EmailStyler", {
    extend: "SYNO.SDS.AppInstance",
    appWindowName: "SYNO.SDS.EmailStyler.MainWindow",
    constructor: function() {
        this.callParent(arguments);
    }
});

// -----------------------------------------------------------------
// Shared API helper
// -----------------------------------------------------------------
SYNO.SDS.EmailStyler.API_PATH = "/webman/3rdparty/EmailStyler/api.cgi";

SYNO.SDS.EmailStyler.apiCall = function(action, params, callback) {
    var headers = { "X-Email-Styler": "1" };
    // authenticate.cgi needs the token when DSM's CSRF protection is on.
    if (SYNO.SDS.Session && SYNO.SDS.Session.SynoToken) {
        headers["X-SYNO-TOKEN"] = SYNO.SDS.Session.SynoToken;
    }
    Ext.Ajax.request({
        url: SYNO.SDS.EmailStyler.API_PATH,
        method: "POST",
        headers: headers,
        timeout: 120000,
        params: Ext.apply({ action: action }, params || {}),
        success: function(response) {
            var resp;
            try {
                resp = Ext.decode(response.responseText);
            } catch (e) {
                resp = { success: false, output: "Bad response from api.cgi" };
            }
            callback(resp);
        },
        failure: function() {
            callback({ success: false, output: "Request to api.cgi failed" });
        }
    });
};

// -----------------------------------------------------------------
// Main window
// -----------------------------------------------------------------
Ext.define("SYNO.SDS.EmailStyler.MainWindow", {
    extend: "SYNO.SDS.AppWindow",

    constructor: function(a) {
        this.appInstance = a.appInstance;
        SYNO.SDS.EmailStyler.MainWindow.superclass.constructor.call(this, Ext.apply({
            layout: "fit",
            resizable: true,
            cls: "syno-app-win emailstyler-win",
            maximizable: true,
            minimizable: true,
            showHelp: false,
            width: 720,
            height: 520,
            minWidth: 640,
            minHeight: 480,
            html: this.buildHtml(),
            listeners: {
                afterrender: {
                    fn: this.onAfterRender,
                    scope: this
                }
            }
        }, a));
    },

    buildHtml: function() {
        return [
            '<style>',
            '  .es-body { display:flex; flex-direction:column; height:100%; padding:8px; box-sizing:border-box; position:relative; }',
            '  .es-toolbar { flex:0 0 auto; padding-bottom:8px; display:flex; align-items:center; gap:8px; }',
            '  .es-body button { padding:5px 18px; cursor:pointer; border-radius:4px; font-size:13px; font-weight:bold; border:1px solid #ccc; background-color:#fff; color:#555; }',
            '  .es-body button:hover { border:1px solid #aaa; background-color:#f0f0f0; }',
            '  .es-body button:disabled { cursor:default; opacity:0.5; }',
            '  .es-body button.es-primary { border:1px solid #1B8AED; background-color:#1B8AED; color:#fff; }',
            '  .es-status { font-size:13px; color:#888; }',
            '  .es-list { flex:1 1 auto; overflow:auto; border:1px solid #ddd; border-radius:4px; background:#fff; color:#222; }',
            '  .es-list table { width:100%; border-collapse:collapse; }',
            '  .es-list, .es-list * { -webkit-user-select:text !important; -moz-user-select:text !important; user-select:text !important; }',
            '  .es-logged-only tr.es-unlogged { display:none; }',
            '  .es-filter { font-size:13px; color:#555; display:flex; align-items:center; gap:4px; cursor:pointer; }',
            '  .es-list td, .es-list th { text-align:left; padding:6px 8px; border-bottom:1px solid #eee; vertical-align:top; font-size:12px; }',
            '  .es-output { flex:0 0 110px; margin:8px 0 0; overflow:auto; background:#f6f8fa; color:#333; padding:8px; font-size:12px; white-space:pre-wrap; border-radius:4px; -webkit-user-select:text; -moz-user-select:text; user-select:text; }',
            '  .es-output:empty { display:none; }',
            '  .es-overlay { display:none; position:absolute; top:0; left:0; right:0; bottom:0; background:rgba(0,0,0,0.45); z-index:1000; align-items:center; justify-content:center; }',
            '  .es-overlay.open { display:flex; }',
            '  .es-preview { background:#fff; width:90%; height:86%; display:flex; flex-direction:column; padding:8px; border-radius:6px; box-sizing:border-box; }',
            '  .es-preview iframe { flex:1 1 auto; border:1px solid #ddd; margin-bottom:8px; }',
            '  .es-modal { background:#fff; color:#222; width:360px; padding:20px; border-radius:6px; box-shadow:0 4px 24px rgba(0,0,0,0.35); }',
            '  .es-buttons { text-align:right; margin-top:10px; }',
            '  .es-buttons button { margin-left:8px; }',
            '</style>',
            '<div class="es-body">',
            '  <div class="es-toolbar">',
            '    <button type="button" class="es-refresh">Refresh</button>',
            '    <button type="button" class="es-show">Preview</button>',
            '    <button type="button" class="es-apply es-primary">Apply</button>',
            '    <button type="button" class="es-undo">Undo</button>',
            '    <label class="es-filter"><input type="checkbox" class="es-logged"> Show only logged</label>',
            '    <span class="es-status"></span>',
            '  </div>',
            '  <div class="es-list"></div>',
            '  <pre class="es-output"></pre>',
            '  <div class="es-overlay es-preview-box">',
            '    <div class="es-preview">',
            '      <iframe sandbox="" title="Preview"></iframe>',
            '      <div class="es-buttons"><button type="button" class="es-close">Close</button></div>',
            '    </div>',
            '  </div>',
            '  <div class="es-overlay es-confirm-box">',
            '    <div class="es-modal">',
            '      <div class="es-question"></div>',
            '      <div class="es-buttons">',
            '        <button type="button" class="es-no">Cancel</button>',
            '        <button type="button" class="es-yes es-primary">OK</button>',
            '      </div>',
            '    </div>',
            '  </div>',
            '</div>'
        ].join("");
    },

    onAfterRender: function() {
        var el = this.body.dom;
        var q = function(selector) { return el.querySelector(selector); };
        this.listEl = q(".es-list");
        this.outputEl = q(".es-output");
        this.statusEl = q(".es-status");
        this.previewEl = q(".es-preview-box");
        this.frameEl = q(".es-preview iframe");
        this.confirmEl = q(".es-confirm-box");
        this.questionEl = q(".es-question");
        this.buttons = [q(".es-refresh"), q(".es-show"), q(".es-apply"), q(".es-undo")];

        Ext.fly(q(".es-refresh")).on("click", this.loadList, this);
        Ext.fly(q(".es-show")).on("click", this.preview, this);
        Ext.fly(q(".es-apply")).on("click", this.apply, this);
        Ext.fly(q(".es-undo")).on("click", this.undo, this);
        var self = this;
        var logged = q(".es-logged");
        Ext.fly(logged).on("click", function() {
            Ext.fly(self.listEl)[logged.checked ? "addClass" : "removeClass"]("es-logged-only");
        });
        // DSM stops text selection in its windows, so keep the event from reaching it.
        this.listEl.addEventListener("selectstart", function(ev) { ev.stopPropagation(); });
        var dialog = q(".es-preview");
        var closePreview = function() { Ext.fly(self.previewEl).removeClass("open"); };
        Ext.fly(q(".es-close")).on("click", closePreview);
        // A click anywhere else in the window, title bar included, closes the preview.
        // Capture phase, so DSM's own handlers cannot swallow the click first.
        this.el.dom.addEventListener("mousedown", function(ev) {
            if (!dialog.contains(ev.target)) {
                closePreview();
            }
        }, true);
        Ext.fly(q(".es-no")).on("click", function() { Ext.fly(this.confirmEl).removeClass("open"); }, this);
        Ext.fly(q(".es-yes")).on("click", function() {
            Ext.fly(this.confirmEl).removeClass("open");
            this.confirmed();
        }, this);
        Ext.fly(el).on("contextmenu", function(ev) { ev.stopPropagation(); });

        this.loadList();
    },

    // One request at a time, with the buttons off while it runs.
    request: function(action, params, message, callback) {
        var self = this;
        var setBusy = function(busy) {
            Ext.each(self.buttons, function(button) { button.disabled = busy; });
            self.statusEl.textContent = busy ? message : "";
        };
        setBusy(true);
        SYNO.SDS.EmailStyler.apiCall(action, params, function(resp) {
            if (self.isDestroyed) { return; }
            setBusy(false);
            callback.call(self, resp || {});
        });
    },

    loadList: function() {
        this.request("list", {}, "Reading\u2026", function(resp) {
            this.listEl.textContent = "";
            if (!resp.success) {
                this.outputEl.textContent = resp.output || "Could not list the mails";
                return;
            }
            this.showList(resp.mails || []);
        });
    },

    showList: function(mails) {
        var table = document.createElement("table");
        var addRow = function(cells, className) {
            var row = table.insertRow(-1);
            row.className = className || "";
            Ext.each(cells, function(content) {
                var cell = row.insertCell(-1);
                if (typeof content === "string") {
                    cell.textContent = content;
                } else {
                    cell.appendChild(content);
                }
            });
        };
        addRow(["", "Mail", "Sent", "Last", "Status"]);
        Ext.each(mails, function(mail) {
            var box = document.createElement("input");
            box.type = "checkbox";
            box.value = mail.tag;
            box.disabled = mail.note !== "can be styled";
            var name = document.createElement("div");
            name.textContent = mail.subject;
            var tag = document.createElement("div");
            tag.textContent = mail.tag;
            tag.style.color = "#888";
            var both = document.createElement("div");
            both.appendChild(name);
            both.appendChild(tag);
            addRow([box, both, mail.count === null ? "not logged" : String(mail.count), mail.last, mail.note],
                mail.count === null ? "es-unlogged" : "");
        });
        this.listEl.appendChild(table);
    },

    selectedTags: function() {
        var tags = [];
        var loggedOnly = Ext.fly(this.listEl).hasClass("es-logged-only");
        Ext.each(this.listEl.querySelectorAll("input:checked"), function(box) {
            // A ticked mail that the filter has hidden is left out.
            if (loggedOnly && box.parentNode.parentNode.className === "es-unlogged") { return; }
            tags.push(box.value);
        });
        return tags.join(",");
    },

    preview: function() {
        this.request("preview", { tags: this.selectedTags() }, "Building preview\u2026", function(resp) {
            if (!resp.success) {
                this.outputEl.textContent = resp.output || "Preview failed";
                return;
            }
            this.frameEl.srcdoc = resp.html;
            Ext.fly(this.previewEl).addClass("open");
        });
    },

    ask: function(question, action) {
        this.questionEl.textContent = question;
        this.confirmed = action;
        Ext.fly(this.confirmEl).addClass("open");
    },

    change: function(action, params, message) {
        this.request(action, params, message, function(resp) {
            this.outputEl.textContent = resp.output || (resp.success ? "Done" : "Failed");
            this.loadList();
        });
    },

    apply: function() {
        var tags = this.selectedTags();
        if (!tags) {
            this.outputEl.textContent = "Tick the mails to style first.";
            return;
        }
        this.ask("Style the ticked mails? A backup is made first.", function() {
            this.change("apply", { tags: tags }, "Applying\u2026");
        });
    },

    undo: function() {
        this.ask("Undo the last change?", function() {
            this.change("undo", {}, "Undoing\u2026");
        });
    },

    onClose: function() {
        SYNO.SDS.EmailStyler.MainWindow.superclass.onClose.apply(this, arguments);
        this.doClose();
        return true;
    }
});
