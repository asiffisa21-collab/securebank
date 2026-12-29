// Auto-connect to Render backend when opened on Cloudflare Pages
const API_BASE_URL = window.location.hostname.endsWith("pages.dev")
    ? "https://securebank-2tx9.onrender.com"
    : "";

const originalFetch = window.fetch;
window.fetch = function (url, options) {
    if (typeof url === "string" && url.startsWith("/api")) {
        url = API_BASE_URL + url;
    }
    return originalFetch.call(window, url, options);
};

// DOM Elements
const loginSection = document.getElementById("login-section");
const dashboardSection = document.getElementById("dashboard-section");
const loginForm = document.getElementById("login-form");
const message = document.getElementById("message");
const signupForm = document.getElementById("signup-form");
const signupMessage = document.getElementById("signup-message");
const forgotForm = document.getElementById("forgot-form");
const forgotMessage = document.getElementById("forgot-message");

const userNameEl = document.getElementById("user-name");
const navUserNameEl = document.getElementById("nav-user-name");
const navUserInitialsEl = document.getElementById("nav-user-initials");
const dropdownUserNameEl = document.getElementById("dropdown-user-name");
const dropdownUserEmailEl = document.getElementById("dropdown-user-email");
const cardHolderNameEl = document.getElementById("card-holder-name");
const accountNumberEl = document.getElementById("account-number");
const cardAccountNumberEl = document.getElementById("card-account-number");
const accountBalanceEl = document.getElementById("account-balance");
const logoutBtn = document.getElementById("logout-btn");
const createAccountBtn = document.getElementById("create-account-btn");
const copyAccountBtn = document.getElementById("copy-account-btn");
const toggleBalanceBtn = document.getElementById("toggle-balance-btn");
const toggleBalanceLabel = document.getElementById("toggle-balance-label");

const profileMenuWrap = document.getElementById("profile-menu-wrap");
const profileMenuBtn = document.getElementById("profile-menu-btn");
const menuSetPinBtn = document.getElementById("menu-set-pin-btn");
const menuPinLabel = document.getElementById("menu-pin-label");
const tilePinSubtitle = document.getElementById("tile-pin-subtitle");
const menuChangePasswordBtn = document.getElementById("menu-change-password-btn");
const pinSetupBanner = document.getElementById("pin-setup-banner");
const adminRoleBadge = document.getElementById("admin-role-badge");
const adminApprovalsSection = document.getElementById("admin-approvals-section");
const adminPendingListEl = document.getElementById("admin-pending-list");
const refreshAdminBtn = document.getElementById("refresh-admin-btn");
const myDepositReqSection = document.getElementById("my-deposit-requests-section");
const myDepositReqListEl = document.getElementById("my-deposit-requests-list");

const statCreditsEl = document.getElementById("stat-credits");
const statDebitsEl = document.getElementById("stat-debits");
const statCountEl = document.getElementById("stat-count");

const depositForm = document.getElementById("deposit-form");
const withdrawForm = document.getElementById("withdraw-form");
const transferForm = document.getElementById("transfer-form");
const setPinForm = document.getElementById("set-pin-form");
const changePasswordForm = document.getElementById("change-password-form");
const transactionListEl = document.getElementById("transaction-list");

let currentUserId = null;
let currentAccountNumber = null;
let currentBalanceValue = 0;
let currentUserHasPin = false;
let currentUserIsAdmin = false;
let isBalanceHidden = false;
let allTransactions = [];

// =========================================================
// UI HELPERS
// =========================================================
function showToast(text, isSuccess = true) {
    const container = document.getElementById("toast-container");
    if (!container) return;

    const toast = document.createElement("div");
    toast.className = "toast " + (isSuccess ? "success" : "error");
    toast.innerHTML =
        '<span class="toast-icon">' + (isSuccess ? "&#10003;" : "!") + "</span>" +
        "<span></span>";
    toast.querySelector("span:last-child").textContent = text;

    container.appendChild(toast);

    setTimeout(function () {
        toast.classList.add("hide");
        setTimeout(function () {
            toast.remove();
        }, 260);
    }, 4000);
}

function setStatusMsg(el, text, isSuccess) {
    if (!el) return;
    el.textContent = text || "";
    el.classList.remove("success", "error");
    if (text) {
        el.classList.add(isSuccess ? "success" : "error");
    }
}

function setButtonLoading(btn, loading) {
    if (!btn) return;
    btn.disabled = loading;
    btn.classList.toggle("is-loading", loading);
}

function formatINR(amount) {
    return Number(amount || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

function getInitials(fullName) {
    if (!fullName) return "SB";
    const parts = fullName.trim().split(/\s+/);
    return (parts[0][0] + (parts[1] ? parts[1][0] : "")).toUpperCase();
}

function updateBalanceDisplay() {
    if (isBalanceHidden) {
        accountBalanceEl.textContent = "••••••";
        if (toggleBalanceLabel) toggleBalanceLabel.textContent = "Show";
    } else {
        accountBalanceEl.textContent = formatINR(currentBalanceValue);
        if (toggleBalanceLabel) toggleBalanceLabel.textContent = "Hide";
    }
}

function updatePinAndAdminUI() {
    if (pinSetupBanner) {
        pinSetupBanner.style.display = currentUserHasPin ? "none" : "flex";
    }
    if (menuPinLabel) {
        menuPinLabel.textContent = currentUserHasPin ? "Change 4-Digit PIN" : "Set 4-Digit PIN";
    }
    if (tilePinSubtitle) {
        tilePinSubtitle.textContent = currentUserHasPin ? "PIN active • Update anytime" : "Required • Tap to set PIN";
    }
    if (adminRoleBadge) {
        adminRoleBadge.style.display = currentUserIsAdmin ? "inline-flex" : "none";
    }
    if (adminApprovalsSection) {
        adminApprovalsSection.style.display = currentUserIsAdmin ? "block" : "none";
    }
}

// Keep PIN fields strictly 4 numeric digits
document.querySelectorAll(".pin-input").forEach(function (input) {
    input.addEventListener("input", function () {
        input.value = input.value.replace(/\D/g, "").slice(0, 4);
    });
});

// Password & PIN Eye Icons
const EYE_OPEN_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';

document.querySelectorAll(".pw-toggle-btn").forEach(function (btn) {
    btn.innerHTML = EYE_OPEN_SVG;
    btn.addEventListener("click", function () {
        const input = document.getElementById(btn.getAttribute("data-target"));
        if (!input) return;
        const isPassword = input.type === "password";
        input.type = isPassword ? "text" : "password";
        btn.innerHTML = isPassword ? EYE_OFF_SVG : EYE_OPEN_SVG;
    });
});

function resetPasswordVisibility(inputIds) {
    inputIds.forEach(function (id) {
        const input = document.getElementById(id);
        if (input) input.type = "password";
        const btn = document.querySelector('.pw-toggle-btn[data-target="' + id + '"]');
        if (btn) btn.innerHTML = EYE_OPEN_SVG;
    });
}

function resetStrengthMeter(barId, textId) {
    const bar = document.getElementById(barId);
    const label = document.getElementById(textId);
    if (bar) {
        bar.style.width = "0%";
        bar.style.background = "transparent";
    }
    if (label) {
        label.textContent = "Enter at least 6 characters";
        label.style.color = "#64748b";
    }
}

function resetAllSensitiveDrawerInputs() {
    if (changePasswordForm) changePasswordForm.reset();
    if (setPinForm) setPinForm.reset();

    const idsToClear = [
        "current-password", "new-password",
        "pin-account-password", "new-transaction-pin", "confirm-transaction-pin",
        "deposit-pin", "withdraw-pin", "transfer-pin"
    ];
    idsToClear.forEach(function (id) {
        const el = document.getElementById(id);
        if (el) el.value = "";
    });

    resetPasswordVisibility(idsToClear);
    resetStrengthMeter("change-strength-bar", "change-strength-text");
}

function bindPasswordStrength(inputId, barId, textId) {
    const input = document.getElementById(inputId);
    const bar = document.getElementById(barId);
    const label = document.getElementById(textId);
    if (!input || !bar || !label) return;

    input.addEventListener("input", function () {
        const val = input.value;
        if (!val) {
            resetStrengthMeter(barId, textId);
            return;
        }

        let score = 0;
        if (val.length >= 6) score++;
        if (val.length >= 10) score++;
        if (/[0-9]/.test(val)) score++;
        if (/[^A-Za-z0-9]/.test(val)) score++;
        if (/[A-Z]/.test(val) && /[a-z]/.test(val)) score++;

        if (val.length < 6 || score <= 1) {
            bar.style.width = "30%";
            bar.style.background = "#dc2626";
            label.textContent = "Weak password — add numbers or symbols";
            label.style.color = "#dc2626";
        } else if (score <= 3) {
            bar.style.width = "65%";
            bar.style.background = "#f59e0b";
            label.textContent = "Medium strength — good to go";
            label.style.color = "#b45309";
        } else {
            bar.style.width = "100%";
            bar.style.background = "#10b981";
            label.textContent = "Strong password";
            label.style.color = "#15803d";
        }
    });
}

bindPasswordStrength("signup-password", "signup-strength-bar", "signup-strength-text");
bindPasswordStrength("forgot-new-password", "forgot-strength-bar", "forgot-strength-text");
bindPasswordStrength("new-password", "change-strength-bar", "change-strength-text");

// =========================================================
// PROFILE DROPDOWN MENU
// =========================================================
function closeProfileMenu() {
    if (!profileMenuWrap) return;
    profileMenuWrap.classList.remove("open");
    if (profileMenuBtn) profileMenuBtn.setAttribute("aria-expanded", "false");
}

if (profileMenuBtn && profileMenuWrap) {
    profileMenuBtn.addEventListener("click", function (event) {
        event.stopPropagation();
        const isOpen = profileMenuWrap.classList.toggle("open");
        profileMenuBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
    });

    document.addEventListener("click", function (event) {
        if (!profileMenuWrap.contains(event.target)) {
            closeProfileMenu();
        }
    });
}

if (menuSetPinBtn) {
    menuSetPinBtn.addEventListener("click", function () {
        closeProfileMenu();
        openDrawer("set-pin-panel");
    });
}

if (menuChangePasswordBtn) {
    menuChangePasswordBtn.addEventListener("click", function () {
        closeProfileMenu();
        openDrawer("change-password-panel");
    });
}

document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
        closeProfileMenu();
        closeDrawer();
    }
});

// =========================================================
// JWT SESSION HELPERS
// =========================================================
function populateUserUI(user) {
    userNameEl.textContent = user.fullName;
    if (navUserNameEl) navUserNameEl.textContent = user.fullName;
    if (navUserInitialsEl) navUserInitialsEl.textContent = getInitials(user.fullName);
    if (dropdownUserNameEl) dropdownUserNameEl.textContent = user.fullName;
    if (dropdownUserEmailEl) dropdownUserEmailEl.textContent = user.email || "";
    if (cardHolderNameEl) cardHolderNameEl.textContent = user.fullName.toUpperCase();
    currentUserHasPin = Boolean(user.hasPin);
    currentUserIsAdmin = Boolean(user.isAdmin);
    updatePinAndAdminUI();
}

function clearSessionAndShowLogin(noticeText) {
    currentUserId = null;
    currentAccountNumber = null;
    currentBalanceValue = 0;
    currentUserHasPin = false;
    currentUserIsAdmin = false;
    isBalanceHidden = false;
    allTransactions = [];
    localStorage.removeItem("secureBankUser");
    localStorage.removeItem("secureBankToken");

    closeProfileMenu();
    closeDrawer();

    loginForm.reset();
    signupForm.reset();
    forgotForm.reset();
    depositForm.reset();
    withdrawForm.reset();
    transferForm.reset();
    resetAllSensitiveDrawerInputs();
    resetPasswordVisibility(["password", "signup-password", "forgot-new-password"]);
    resetStrengthMeter("signup-strength-bar", "signup-strength-text");
    resetStrengthMeter("forgot-strength-bar", "forgot-strength-text");

    if (adminApprovalsSection) adminApprovalsSection.style.display = "none";
    if (myDepositReqSection) myDepositReqSection.style.display = "none";
    if (pinSetupBanner) pinSetupBanner.style.display = "none";
    if (adminRoleBadge) adminRoleBadge.style.display = "none";

    const txSearch = document.getElementById("tx-search");
    const txFilter = document.getElementById("tx-filter");
    if (txSearch) txSearch.value = "";
    if (txFilter) txFilter.value = "ALL";

    dashboardSection.style.display = "none";
    loginSection.style.display = "grid";
    showAuthPanel("login");

    if (noticeText) {
        setStatusMsg(message, noticeText, false);
        showToast(noticeText, false);
    }
}

async function authFetch(url, options) {
    const token = localStorage.getItem("secureBankToken");
    const fetchOptions = options ? Object.assign({}, options) : {};
    const headers = Object.assign({}, fetchOptions.headers || {});

    if (token) {
        headers["Authorization"] = "Bearer " + token;
    }
    fetchOptions.headers = headers;

    const response = await fetch(url, fetchOptions);

    if (response.status === 401) {
        const errText = await response.clone().text();
        if (errText.toLowerCase().includes("token")) {
            clearSessionAndShowLogin("Session expired! Please log in again.");
        }
    }

    return response;
}

async function refreshCurrentUserProfile() {
    try {
        const response = await authFetch("/api/users/me");
        if (response.ok) {
            const freshUser = await response.json();
            localStorage.setItem("secureBankUser", JSON.stringify(freshUser));
            populateUserUI(freshUser);
            if (currentUserIsAdmin) {
                loadAdminPendingDeposits();
            }
        }
    } catch (err) {
        // Silently ignore network hiccup on refresh
    }
}

// =========================================================
// 0. AUTH PANEL SWITCHER
// =========================================================
const tabLogin = document.getElementById("tab-login");
const tabSignup = document.getElementById("tab-signup");
const authTabsWrap = document.getElementById("auth-tabs-wrap");
const loginBox = document.getElementById("login-box");
const signupBox = document.getElementById("signup-box");
const forgotBox = document.getElementById("forgot-box");
const authEyebrow = document.getElementById("auth-eyebrow");
const authHeading = document.getElementById("auth-heading");
const authSubtext = document.getElementById("auth-subtext");

function showAuthPanel(panelName) {
    loginBox.classList.remove("active-panel");
    signupBox.classList.remove("active-panel");
    forgotBox.classList.remove("active-panel");
    setStatusMsg(message, "", false);
    setStatusMsg(signupMessage, "", false);
    setStatusMsg(forgotMessage, "", false);

    if (panelName === "login") {
        authTabsWrap.style.display = "grid";
        tabLogin.classList.add("active");
        tabSignup.classList.remove("active");
        loginBox.classList.add("active-panel");
        authEyebrow.textContent = "WELCOME BACK";
        authHeading.textContent = "Access your account";
        authSubtext.textContent = "Sign in or open a new SecureBank account in seconds.";
    } else if (panelName === "signup") {
        authTabsWrap.style.display = "grid";
        tabSignup.classList.add("active");
        tabLogin.classList.remove("active");
        signupBox.classList.add("active-panel");
        authEyebrow.textContent = "GET STARTED";
        authHeading.textContent = "Create your account";
        authSubtext.textContent = "Open your digital banking profile with instant access.";
    } else if (panelName === "forgot") {
        authTabsWrap.style.display = "none";
        forgotBox.classList.add("active-panel");
        authEyebrow.textContent = "ACCOUNT RECOVERY";
        authHeading.textContent = "Reset your password";
        authSubtext.textContent = "Verify your email and account number to set a new password.";
    }
}

tabLogin.addEventListener("click", function () { showAuthPanel("login"); });
tabSignup.addEventListener("click", function () { showAuthPanel("signup"); });
document.getElementById("open-forgot-btn").addEventListener("click", function () { showAuthPanel("forgot"); });
document.getElementById("back-to-login-btn").addEventListener("click", function () { showAuthPanel("login"); });

// =========================================================
// 1. SIGN UP
// =========================================================
signupForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const fullName = document.getElementById("signup-name").value.trim();
    const email = document.getElementById("signup-email").value.trim();
    const password = document.getElementById("signup-password").value;
    const btn = document.getElementById("signup-submit-btn");

    if (!fullName || !email || password.length < 6) {
        setStatusMsg(signupMessage, "Please fill all fields (password min 6 characters).", false);
        return;
    }

    setButtonLoading(btn, true);
    try {
        const response = await fetch("/api/users/signup", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ fullName, email, password })
        });

        if (response.ok) {
            signupForm.reset();
            resetStrengthMeter("signup-strength-bar", "signup-strength-text");
            showToast("Account created! You can now sign in.", true);
            showAuthPanel("login");
            document.getElementById("email").value = email;
            setStatusMsg(message, "Account created! Please sign in with your password.", true);
        } else {
            const errorText = await response.text();
            setStatusMsg(signupMessage, errorText, false);
        }
    } catch (err) {
        setStatusMsg(signupMessage, "Network error. Please try again in a moment.", false);
    } finally {
        setButtonLoading(btn, false);
    }
});

// =========================================================
// 2. LOGIN
// =========================================================
loginForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;
    const btn = document.getElementById("login-submit-btn");

    if (!email || !password) {
        setStatusMsg(message, "Please enter both email and password.", false);
        return;
    }

    setButtonLoading(btn, true);
    try {
        const response = await fetch("/api/users/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, password })
        });

        if (response.ok) {
            const data = await response.json();
            currentUserId = data.id;
            setStatusMsg(message, "", false);

            const userObj = {
                id: data.id,
                fullName: data.fullName,
                email: data.email,
                hasPin: Boolean(data.hasPin),
                isAdmin: Boolean(data.isAdmin)
            };
            localStorage.setItem("secureBankUser", JSON.stringify(userObj));
            localStorage.setItem("secureBankToken", data.token);

            resetAllSensitiveDrawerInputs();
            closeProfileMenu();
            closeDrawer();

            loginSection.style.display = "none";
            dashboardSection.style.display = "block";
            populateUserUI(userObj);
            showToast("Welcome back, " + data.fullName + "!", true);

            loadAccount(currentUserId);
            loadMyDepositRequests();
            if (currentUserIsAdmin) {
                loadAdminPendingDeposits();
            }
        } else {
            const errorText = await response.text();
            setStatusMsg(message, errorText, false);
        }
    } catch (err) {
        setStatusMsg(message, "Could not connect to server. Please try again.", false);
    } finally {
        setButtonLoading(btn, false);
    }
});

// =========================================================
// 3. FORGOT PASSWORD
// =========================================================
forgotForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const email = document.getElementById("forgot-email").value.trim();
    const accountNumber = document.getElementById("forgot-account").value.trim();
    const newPassword = document.getElementById("forgot-new-password").value;
    const btn = document.getElementById("forgot-submit-btn");

    if (!email || !accountNumber || newPassword.length < 6) {
        setStatusMsg(forgotMessage, "Enter valid email, account number, and a 6+ character password.", false);
        return;
    }

    setButtonLoading(btn, true);
    try {
        const response = await fetch("/api/users/forgot-password", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, accountNumber, newPassword })
        });

        const resultText = await response.text();
        if (response.ok) {
            forgotForm.reset();
            resetStrengthMeter("forgot-strength-bar", "forgot-strength-text");
            showToast(resultText, true);
            showAuthPanel("login");
            document.getElementById("email").value = email;
            setStatusMsg(message, resultText, true);
        } else {
            setStatusMsg(forgotMessage, resultText, false);
        }
    } catch (err) {
        setStatusMsg(forgotMessage, "Network error. Please try again.", false);
    } finally {
        setButtonLoading(btn, false);
    }
});

// =========================================================
// 4. LOAD ACCOUNT, PASSBOOK, DEPOSIT REQUESTS & ADMIN QUEUE
// =========================================================
async function loadAccount(userId) {
    try {
        const response = await authFetch("/api/accounts/" + userId);

        if (response.ok) {
            const account = await response.json();
            currentAccountNumber = account.accountNumber;
            currentBalanceValue = Number(account.balance || 0);

            accountNumberEl.textContent = account.accountNumber;
            if (cardAccountNumberEl) cardAccountNumberEl.textContent = account.accountNumber;
            updateBalanceDisplay();
            createAccountBtn.style.display = "none";

            loadTransactions(account.accountNumber);
        } else if (response.status !== 401) {
            currentAccountNumber = null;
            currentBalanceValue = 0;
            accountNumberEl.textContent = "Not opened yet";
            if (cardAccountNumberEl) cardAccountNumberEl.textContent = "NO ACTIVE ACCOUNT";
            updateBalanceDisplay();
            createAccountBtn.style.display = "inline-flex";
            allTransactions = [];
            updateTransactionStats();
            transactionListEl.innerHTML = '<tr><td colspan="3" class="empty-row">Open a bank account above to start transacting.</td></tr>';
        }
    } catch (err) {
        showToast("Failed to load account details.", false);
    }
}

async function loadTransactions(accountNumber) {
    const response = await authFetch("/api/accounts/" + accountNumber + "/transactions");
    if (response.ok) {
        allTransactions = await response.json();
        updateTransactionStats();
        renderTransactions();
    }
}

async function loadMyDepositRequests() {
    try {
        const response = await authFetch("/api/accounts/deposit-requests");
        if (!response.ok) return;
        const requests = await response.json();

        if (!requests || requests.length === 0) {
            myDepositReqSection.style.display = "none";
            return;
        }

        myDepositReqSection.style.display = "block";
        myDepositReqListEl.innerHTML = "";

        requests.forEach(function (req) {
            const row = document.createElement("tr");
            const dateText = new Date(req.requestedAt).toLocaleString("en-IN", {
                dateStyle: "medium",
                timeStyle: "short"
            });
            const statusLower = (req.status || "PENDING").toLowerCase();

            row.innerHTML =
                '<td class="amount-credit">+&#8377;' + formatINR(req.amount) + "</td>" +
                '<td><span class="status-pill ' + statusLower + '">' + req.status + "</span></td>" +
                "<td>" + dateText + "</td>";
            myDepositReqListEl.appendChild(row);
        });
    } catch (err) {
        // Ignore if not available yet
    }
}

async function loadAdminPendingDeposits() {
    if (!currentUserIsAdmin) return;
    try {
        const response = await authFetch("/api/accounts/admin/pending-deposits");
        if (!response.ok) return;
        const pendingList = await response.json();

        adminPendingListEl.innerHTML = "";
        if (!pendingList || pendingList.length === 0) {
            adminPendingListEl.innerHTML = '<tr><td colspan="5" class="empty-row">No pending high-value deposits right now.</td></tr>';
            return;
        }

        pendingList.forEach(function (req) {
            const row = document.createElement("tr");
            const dateText = new Date(req.requestedAt).toLocaleString("en-IN", {
                dateStyle: "medium",
                timeStyle: "short"
            });

            const nameTd = document.createElement("td");
            nameTd.textContent = req.userName;

            const accTd = document.createElement("td");
            accTd.innerHTML = "<strong></strong>";
            accTd.querySelector("strong").textContent = req.accountNumber;

            const amtTd = document.createElement("td");
            amtTd.className = "amount-credit";
            amtTd.innerHTML = "+&#8377;" + formatINR(req.amount);

            const dateTd = document.createElement("td");
            dateTd.textContent = dateText;

            const actionTd = document.createElement("td");
            const btnWrap = document.createElement("div");
            btnWrap.className = "admin-btn-group";

            const approveBtn = document.createElement("button");
            approveBtn.type = "button";
            approveBtn.className = "btn-approve-sm";
            approveBtn.textContent = "Approve";
            approveBtn.addEventListener("click", function () {
                handleAdminDepositDecision(req.id, "approve", approveBtn, rejectBtn);
            });

            const rejectBtn = document.createElement("button");
            rejectBtn.type = "button";
            rejectBtn.className = "btn-reject-sm";
            rejectBtn.textContent = "Reject";
            rejectBtn.addEventListener("click", function () {
                handleAdminDepositDecision(req.id, "reject", approveBtn, rejectBtn);
            });

            btnWrap.appendChild(approveBtn);
            btnWrap.appendChild(rejectBtn);
            actionTd.appendChild(btnWrap);

            row.appendChild(nameTd);
            row.appendChild(accTd);
            row.appendChild(amtTd);
            row.appendChild(dateTd);
            row.appendChild(actionTd);
            adminPendingListEl.appendChild(row);
        });
    } catch (err) {
        showToast("Could not load pending approvals.", false);
    }
}

async function handleAdminDepositDecision(requestId, action, approveBtn, rejectBtn) {
    approveBtn.disabled = true;
    rejectBtn.disabled = true;
    try {
        const response = await authFetch("/api/accounts/admin/deposits/" + requestId + "/" + action, {
            method: "POST"
        });
        const resultText = await response.text();
        showToast(resultText, response.ok);
        if (response.ok) {
            loadAdminPendingDeposits();
            loadMyDepositRequests();
            if (currentUserId) loadAccount(currentUserId);
        }
    } catch (err) {
        showToast("Network error while processing approval.", false);
    } finally {
        approveBtn.disabled = false;
        rejectBtn.disabled = false;
    }
}

if (refreshAdminBtn) {
    refreshAdminBtn.addEventListener("click", loadAdminPendingDeposits);
}

function updateTransactionStats() {
    let credits = 0;
    let debits = 0;
    allTransactions.forEach(function (tx) {
        const isCredit = tx.type === "DEPOSIT" || tx.type === "TRANSFER_RECEIVED";
        if (isCredit) credits += Number(tx.amount || 0);
        else debits += Number(tx.amount || 0);
    });
    if (statCreditsEl) statCreditsEl.innerHTML = "&#8377;" + formatINR(credits);
    if (statDebitsEl) statDebitsEl.innerHTML = "&#8377;" + formatINR(debits);
    if (statCountEl) statCountEl.textContent = String(allTransactions.length);
}

function getFilteredTransactions() {
    const filterEl = document.getElementById("tx-filter");
    const searchEl = document.getElementById("tx-search");
    const filterValue = filterEl ? filterEl.value : "ALL";
    const query = searchEl ? searchEl.value.trim().toLowerCase() : "";

    return allTransactions.filter(function (tx) {
        let matchesFilter = true;
        if (filterValue === "TRANSFER") {
            matchesFilter = tx.type.startsWith("TRANSFER");
        } else if (filterValue !== "ALL") {
            matchesFilter = tx.type === filterValue;
        }

        if (!matchesFilter) return false;
        if (!query) return true;

        const label = tx.type.replace("_", " ").toLowerCase();
        const amountStr = String(tx.amount);
        const dateStr = new Date(tx.timestamp).toLocaleString().toLowerCase();
        return label.includes(query) || amountStr.includes(query) || dateStr.includes(query);
    });
}

function renderTransactions() {
    const transactions = getFilteredTransactions();
    transactionListEl.innerHTML = "";

    if (transactions.length === 0) {
        transactionListEl.innerHTML = '<tr><td colspan="3" class="empty-row">No matching transactions found.</td></tr>';
        return;
    }

    transactions.forEach(function (tx) {
        const row = document.createElement("tr");
        const dateText = new Date(tx.timestamp).toLocaleString("en-IN", {
            dateStyle: "medium",
            timeStyle: "short"
        });

        const isCredit = tx.type === "DEPOSIT" || tx.type === "TRANSFER_RECEIVED";
        const badgeClass = isCredit ? "tx-badge credit" : "tx-badge debit";
        const amountClass = isCredit ? "amount-credit" : "amount-debit";
        const sign = isCredit ? "+" : "-";
        const arrow = isCredit ? "&#8595;" : "&#8593;";
        const label = tx.type.replace("_", " ");

        row.innerHTML =
            '<td><span class="' + badgeClass + '">' + arrow + " " + label + "</span></td>" +
            '<td class="' + amountClass + '">' + sign + "&#8377;" + formatINR(tx.amount) + "</td>" +
            "<td>" + dateText + "</td>";

        transactionListEl.appendChild(row);
    });
}

// Filter, Search & CSV Export
const txFilterEl = document.getElementById("tx-filter");
if (txFilterEl) txFilterEl.addEventListener("change", renderTransactions);

const txSearchEl = document.getElementById("tx-search");
if (txSearchEl) txSearchEl.addEventListener("input", renderTransactions);

const downloadCsvBtn = document.getElementById("download-csv-btn");
if (downloadCsvBtn) {
    downloadCsvBtn.addEventListener("click", function () {
        const list = getFilteredTransactions();
        if (list.length === 0) {
            showToast("No transactions to download!", false);
            return;
        }

        let csvContent = "Type,Amount (INR),Date & Time\n";
        list.forEach(function (tx) {
            const label = tx.type.replace("_", " ");
            const isCredit = tx.type === "DEPOSIT" || tx.type === "TRANSFER_RECEIVED";
            const signedAmount = (isCredit ? "+" : "-") + Number(tx.amount).toFixed(2);
            const dateText = new Date(tx.timestamp).toLocaleString();
            csvContent += '"' + label + '","' + signedAmount + '","' + dateText + '"\n';
        });

        const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "SecureBank_Statement_" + (currentAccountNumber || "Account") + ".csv";
        link.click();
        URL.revokeObjectURL(url);

        showToast("Statement CSV downloaded!", true);
    });
}

// =========================================================
// 5. DASHBOARD INTERACTIONS
// =========================================================
if (copyAccountBtn) {
    copyAccountBtn.addEventListener("click", function () {
        if (!currentAccountNumber) {
            showToast("No account number to copy yet.", false);
            return;
        }
        navigator.clipboard.writeText(currentAccountNumber).then(function () {
            showToast("Account number copied: " + currentAccountNumber, true);
        }).catch(function () {
            showToast("Could not copy automatically.", false);
        });
    });
}

if (toggleBalanceBtn) {
    toggleBalanceBtn.addEventListener("click", function () {
        isBalanceHidden = !isBalanceHidden;
        updateBalanceDisplay();
    });
}

createAccountBtn.addEventListener("click", async function () {
    const response = await authFetch("/api/accounts/create/" + currentUserId, {
        method: "POST"
    });

    if (response.ok) {
        showToast("Bank account opened successfully!", true);
        loadAccount(currentUserId);
    } else {
        const errorText = await response.text();
        showToast(errorText, false);
    }
});

document.querySelectorAll(".amount-chip").forEach(function (chip) {
    chip.addEventListener("click", function () {
        const input = document.getElementById(chip.getAttribute("data-target"));
        if (!input) return;
        const current = Number(input.value || 0);
        const add = Number(chip.getAttribute("data-value") || 0);
        input.value = current + add;
        input.focus();
    });
});

// =========================================================
// 6. DEPOSIT, WITHDRAW, TRANSFER (All 4-Digit PIN Protected)
// =========================================================
depositForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (!currentAccountNumber) {
        showToast("Please open a bank account first!", false);
        return;
    }

    const amount = Number(document.getElementById("deposit-amount").value);
    const pin = document.getElementById("deposit-pin").value.trim();

    if (!/^\d{4}$/.test(pin)) {
        showToast("Please enter your 4-digit Transaction PIN.", false);
        return;
    }

    const btn = depositForm.querySelector('button[type="submit"]');
    setButtonLoading(btn, true);

    try {
        const response = await authFetch("/api/accounts/deposit", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ accountNumber: currentAccountNumber, amount, pin })
        });
        const resultText = await response.text();
        if (response.ok) {
            showToast(resultText, true);
            depositForm.reset();
            closeDrawer();
            loadAccount(currentUserId);
            loadMyDepositRequests();
            if (currentUserIsAdmin) loadAdminPendingDeposits();
        } else {
            showToast(resultText, false);
        }
    } finally {
        setButtonLoading(btn, false);
    }
});

withdrawForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (!currentAccountNumber) {
        showToast("Please open a bank account first!", false);
        return;
    }

    const amount = Number(document.getElementById("withdraw-amount").value);
    const pin = document.getElementById("withdraw-pin").value.trim();

    if (!/^\d{4}$/.test(pin)) {
        showToast("Please enter your 4-digit Transaction PIN.", false);
        return;
    }

    const btn = withdrawForm.querySelector('button[type="submit"]');
    setButtonLoading(btn, true);

    try {
        const response = await authFetch("/api/accounts/withdraw", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ accountNumber: currentAccountNumber, amount, pin })
        });
        const resultText = await response.text();
        if (response.ok) {
            showToast(resultText, true);
            withdrawForm.reset();
            closeDrawer();
            loadAccount(currentUserId);
        } else {
            showToast(resultText, false);
        }
    } finally {
        setButtonLoading(btn, false);
    }
});

transferForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (!currentAccountNumber) {
        showToast("Please open a bank account first!", false);
        return;
    }

    const toAccountNumber = document.getElementById("transfer-to").value.trim();
    const amount = Number(document.getElementById("transfer-amount").value);
    const pin = document.getElementById("transfer-pin").value.trim();

    if (!/^\d{4}$/.test(pin)) {
        showToast("Please enter your 4-digit Transaction PIN.", false);
        return;
    }

    const btn = transferForm.querySelector('button[type="submit"]');
    setButtonLoading(btn, true);

    try {
        const response = await authFetch("/api/accounts/transfer", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                fromAccountNumber: currentAccountNumber,
                toAccountNumber: toAccountNumber,
                amount: amount,
                pin: pin
            })
        });
        const resultText = await response.text();
        if (response.ok) {
            showToast(resultText, true);
            transferForm.reset();
            closeDrawer();
            loadAccount(currentUserId);
        } else {
            showToast(resultText, false);
        }
    } finally {
        setButtonLoading(btn, false);
    }
});

// =========================================================
// 7. SET / CHANGE 4-DIGIT TRANSACTION PIN
// =========================================================
if (setPinForm) {
    setPinForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const accountPassword = document.getElementById("pin-account-password").value;
        const pin = document.getElementById("new-transaction-pin").value.trim();
        const confirmPin = document.getElementById("confirm-transaction-pin").value.trim();
        const btn = document.getElementById("set-pin-submit-btn");

        if (!accountPassword) {
            showToast("Please enter your account login password.", false);
            return;
        }
        if (!/^\d{4}$/.test(pin)) {
            showToast("Transaction PIN must be exactly 4 digits.", false);
            return;
        }
        if (pin !== confirmPin) {
            showToast("PIN and Confirm PIN do not match!", false);
            return;
        }

        setButtonLoading(btn, true);
        try {
            const response = await authFetch("/api/users/set-pin", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ accountPassword, pin })
            });

            const resultText = await response.text();
            if (response.ok) {
                currentUserHasPin = true;
                const stored = localStorage.getItem("secureBankUser");
                if (stored) {
                    const u = JSON.parse(stored);
                    u.hasPin = true;
                    localStorage.setItem("secureBankUser", JSON.stringify(u));
                }
                updatePinAndAdminUI();
                showToast(resultText, true);
                resetAllSensitiveDrawerInputs();
                closeDrawer();
            } else {
                showToast(resultText, false);
            }
        } finally {
            setButtonLoading(btn, false);
        }
    });
}

// =========================================================
// 8. CHANGE PASSWORD
// =========================================================
if (changePasswordForm) {
    changePasswordForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const currentPassword = document.getElementById("current-password").value;
        const newPassword = document.getElementById("new-password").value;
        const btn = document.getElementById("change-pw-submit-btn");

        if (!currentPassword || newPassword.length < 6) {
            showToast("New password must be at least 6 characters.", false);
            return;
        }

        setButtonLoading(btn, true);
        try {
            const response = await authFetch("/api/users/change-password", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ currentPassword, newPassword })
            });

            const resultText = await response.text();
            if (response.ok) {
                showToast(resultText, true);
                resetAllSensitiveDrawerInputs();
                closeDrawer();
            } else {
                showToast(resultText, false);
            }
        } finally {
            setButtonLoading(btn, false);
        }
    });
}

// =========================================================
// 9. SLIDE-IN DRAWER & LOGOUT
// =========================================================
const drawerOverlay = document.getElementById("drawer-overlay");
const actionDrawer = document.getElementById("action-drawer");
const drawerEyebrow = document.getElementById("drawer-eyebrow");
const drawerTitle = document.getElementById("drawer-title");
const closeDrawerBtn = document.getElementById("close-drawer-btn");
const drawerPanels = document.querySelectorAll(".drawer-panel");

const drawerTitles = {
    "deposit-panel": "Deposit Money",
    "withdraw-panel": "Withdraw Money",
    "transfer-panel": "Transfer Money",
    "set-pin-panel": "4-Digit Transaction PIN",
    "change-password-panel": "Change Password"
};

function openDrawer(panelId) {
    // If user tries to transact without setting PIN, redirect them to Set PIN panel
    if ((panelId === "deposit-panel" || panelId === "withdraw-panel" || panelId === "transfer-panel") && !currentUserHasPin) {
        showToast("Please set your 4-digit Transaction PIN first!", false);
        panelId = "set-pin-panel";
    }

    resetAllSensitiveDrawerInputs();

    drawerPanels.forEach(function (panel) {
        panel.classList.remove("active-drawer-panel");
    });

    if (panelId === "change-password-panel" || panelId === "set-pin-panel") {
        if (drawerEyebrow) drawerEyebrow.textContent = "ACCOUNT SECURITY";
    } else {
        if (drawerEyebrow) drawerEyebrow.textContent = "PIN-VERIFIED TRANSACTION";
    }

    const targetPanel = document.getElementById(panelId);
    if (targetPanel) {
        targetPanel.classList.add("active-drawer-panel");
        drawerTitle.textContent = drawerTitles[panelId] || "Banking Action";
    }

    drawerOverlay.classList.add("open");
    actionDrawer.classList.add("open");
}

function closeDrawer() {
    drawerOverlay.classList.remove("open");
    actionDrawer.classList.remove("open");
    resetAllSensitiveDrawerInputs();
}

document.querySelectorAll(".open-drawer-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
        openDrawer(btn.getAttribute("data-panel"));
    });
});

closeDrawerBtn.addEventListener("click", closeDrawer);
drawerOverlay.addEventListener("click", closeDrawer);

logoutBtn.addEventListener("click", function () {
    clearSessionAndShowLogin("");
    showToast("Logged out securely.", true);
});

// =========================================================
// 10. RESTORE SESSION ON PAGE REFRESH
// =========================================================
const savedUser = localStorage.getItem("secureBankUser");
const savedToken = localStorage.getItem("secureBankToken");
if (savedUser && savedToken) {
    const user = JSON.parse(savedUser);
    currentUserId = user.id;
    resetAllSensitiveDrawerInputs();
    loginSection.style.display = "none";
    dashboardSection.style.display = "block";
    populateUserUI(user);
    loadAccount(currentUserId);
    loadMyDepositRequests();
    refreshCurrentUserProfile();
} else {
    localStorage.removeItem("secureBankUser");
    localStorage.removeItem("secureBankToken");
}