"use strict";

(() => {
  const recipient = "hangloose2425@proton.me";
  const accountStorageKey = "gelo-store-accounts";
  const sessionStorageKey = "gelo-store-session";
  const encoder = new TextEncoder();
  const redirectToLogin = () => {
    window.location.replace(`login.html?retorno=${encodeURIComponent(window.location.pathname.split("/").pop() || "index.html")}`);
  };

  const getAccounts = () => {
    try {
      const accounts = JSON.parse(localStorage.getItem(accountStorageKey) || "{}");
      return accounts && typeof accounts === "object" && !Array.isArray(accounts) ? accounts : {};
    } catch (error) {
      throw new Error("Não foi possível ler as contas salvas neste navegador.", { cause: error });
    }
  };

  const makePasswordHash = async (password, salt) => {
    if (!window.crypto?.subtle) {
      throw new Error("O acesso seguro exige que esta página seja aberta por uma conexão HTTPS ou localhost.");
    }
    const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt, iterations: 120000, hash: "SHA-256" },
      key,
      256
    );
    return Array.from(new Uint8Array(bits), byte => byte.toString(16).padStart(2, "0")).join("");
  };

  const bytesToBase64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)));
  const base64ToBytes = value => Uint8Array.from(atob(value), character => character.charCodeAt(0));
  const setAuthStatus = message => {
    const status = document.querySelector(".auth-status");
    if (status) status.textContent = message;
  };

  const initializeAuth = () => {
    const authForms = document.querySelectorAll("[data-auth-form]");
    if (authForms.length) {
      if (sessionStorage.getItem(sessionStorageKey)) {
        window.location.replace("index.html");
        return;
      }

      const tabButtons = document.querySelectorAll("[data-auth-tab]");
      const showAuthForm = type => {
        authForms.forEach(form => { form.hidden = form.dataset.authForm !== type; });
        tabButtons.forEach(button => {
          const active = button.dataset.authTab === type;
          button.classList.toggle("is-active", active);
          button.setAttribute("aria-pressed", String(active));
        });
        setAuthStatus("");
      };

      tabButtons.forEach(button => button.addEventListener("click", () => showAuthForm(button.dataset.authTab)));

      const returnPage = new URLSearchParams(window.location.search).get("retorno");
      const allowedReturnPage = returnPage === "ticket.html" ? "ticket.html" : "index.html";

      authForms.forEach(form => form.addEventListener("submit", async event => {
        event.preventDefault();
        const email = new FormData(form).get("email").toString().trim().toLowerCase();
        const password = new FormData(form).get("password").toString();
        const isRegistration = form.dataset.authForm === "register";
        setAuthStatus("Validando acesso…");

        try {
          const accounts = getAccounts();
          if (isRegistration) {
            const confirmation = new FormData(form).get("confirm-password").toString();
            if (password !== confirmation) {
              setAuthStatus("As senhas não coincidem.");
              return;
            }
            if (accounts[email]) {
              setAuthStatus("Já existe uma conta para este e-mail. Entre com sua senha.");
              return;
            }
            const salt = crypto.getRandomValues(new Uint8Array(16));
            accounts[email] = {
              salt: bytesToBase64(salt),
              hash: await makePasswordHash(password, salt)
            };
            localStorage.setItem(accountStorageKey, JSON.stringify(accounts));
          } else {
            const account = accounts[email];
            if (!account || typeof account.salt !== "string" || typeof account.hash !== "string") {
              setAuthStatus("E-mail ou senha incorretos. Confira os dados ou crie uma conta.");
              return;
            }
            const enteredHash = await makePasswordHash(password, base64ToBytes(account.salt));
            if (enteredHash !== account.hash) {
              setAuthStatus("E-mail ou senha incorretos. Confira os dados e tente novamente.");
              return;
            }
          }

          sessionStorage.setItem(sessionStorageKey, email);
          window.location.replace(allowedReturnPage);
        } catch (error) {
          console.error(error);
          setAuthStatus(error instanceof Error ? error.message : "Não foi possível concluir o acesso.");
        }
      }));
    }

    if (document.body.hasAttribute("data-protected-page")) {
      if (!sessionStorage.getItem(sessionStorageKey)) {
        redirectToLogin();
        return;
      }
      document.body.classList.add("access-granted");
    }

    document.querySelectorAll("[data-logout]").forEach(button => button.addEventListener("click", () => {
      sessionStorage.removeItem(sessionStorageKey);
      redirectToLogin();
    }));
  };

  const initializeNavigation = () => {
    const toggle = document.querySelector(".menu-toggle");
    const links = document.querySelector(".nav-links");
    if (!toggle || !links) return;
    toggle.addEventListener("click", () => {
      const isOpen = links.classList.toggle("is-open");
      toggle.classList.toggle("is-open", isOpen);
      toggle.setAttribute("aria-expanded", String(isOpen));
      toggle.setAttribute("aria-label", isOpen ? "Fechar menu de navegação" : "Abrir menu de navegação");
    });
    links.querySelectorAll("a").forEach(link => link.addEventListener("click", () => {
      links.classList.remove("is-open");
      toggle.classList.remove("is-open");
      toggle.setAttribute("aria-expanded", "false");
      toggle.setAttribute("aria-label", "Abrir menu de navegação");
    }));
    document.addEventListener("keydown", event => {
      if (event.key !== "Escape" || !links.classList.contains("is-open")) return;
      links.classList.remove("is-open");
      toggle.classList.remove("is-open");
      toggle.setAttribute("aria-expanded", "false");
      toggle.setAttribute("aria-label", "Abrir menu de navegação");
      toggle.focus();
    });
    document.addEventListener("click", event => {
      if (!(event.target instanceof Node) || links.contains(event.target) || toggle.contains(event.target)) return;
      links.classList.remove("is-open");
      toggle.classList.remove("is-open");
      toggle.setAttribute("aria-expanded", "false");
      toggle.setAttribute("aria-label", "Abrir menu de navegação");
    });
  };

  const initializeMailForms = () => {
    document.querySelectorAll("[data-mailto-form]").forEach(form => form.addEventListener("submit", event => {
      event.preventDefault();
      const fields = Array.from(new FormData(form).entries())
        .filter(([, value]) => value.toString().trim())
        .map(([label, value]) => `${label}: ${value.toString().trim()}`);
      const subject = form.dataset.subject || "Mensagem";
      const mailto = `mailto:${recipient}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(fields.join("\n"))}`;
      const status = form.querySelector(".form-status");
      if (status) status.textContent = `Seu aplicativo de e-mail será aberto para ${recipient}. Revise a mensagem e confirme o envio.`;
      window.location.href = mailto;
    }));

    const planSelect = document.querySelector("#order-plan");
    if (planSelect) {
      const chosenPlan = new URLSearchParams(window.location.search).get("plano");
      if (chosenPlan === "5g" || chosenPlan === "10g") planSelect.value = chosenPlan === "5g"
        ? "5g de gelo / ice — R$ 750"
        : "10g de gelo / ice — R$ 1.500";
    }
  };

  initializeAuth();
  initializeNavigation();
  initializeMailForms();
})();
