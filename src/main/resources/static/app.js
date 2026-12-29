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
const dropdownUserKycEl = document.getElementById("dropdown-user-kyc");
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
const seniorRoleBadge = document.getElementById("senior-role-badge");
const seniorProtectionBanner = document.getElementById("senior-protection-banner");
const withdrawTileSub = document.getElementById("withdraw-tile-sub");
const transferTileSub = document.getElementById("transfer-tile-sub");
const withdrawCallout = document.getElementById("withdraw-callout");
const transferCallout = document.getElementById("transfer-callout");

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
let currentUserProfile = null;
let currentAccountNumber = null;
let currentBalanceValue = 0;
let currentUserHasPin = false;
let currentUserIsAdmin = false;
let currentUserIsSenior = false;
let isBalanceHidden = false;
let allTransactions = [];

// =========================================================
// UI & FORMATTING HELPERS (IST Timezone + Safe HTML Escaping)
// =========================================================
function escapeHtml(text) {
    if (text === null || text === undefined) return "";
    return String(text)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

// Always format timestamps strictly in Indian Standard Time (Asia/Kolkata)
function formatIST(timestamp) {
    if (!timestamp) return "-";
    let str = String(timestamp).trim();
    const hasZone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(str);
    if (!hasZone) {
        // Backend stores LocalDateTime.now(Asia/Kolkata); attach +05:30 so browser never shifts it
        str = str.replace(/(\.\d{3})\d+$/, "$1") + "+05:30";
    }
    const date = new Date(str);
    if (isNaN(date.getTime())) return String(timestamp);

    return date.toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true
    }) + " IST";
}

function getCurrentISTString() {
    return new Date().toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true
    }) + " IST";
}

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
    }, 4200);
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

function updateRoleAndSecurityUI() {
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
    if (seniorRoleBadge) {
        seniorRoleBadge.style.display = currentUserIsSenior ? "inline-flex" : "none";
    }
    if (seniorProtectionBanner) {
        seniorProtectionBanner.style.display = currentUserIsSenior ? "flex" : "none";
    }

    // Dynamic limits text for Senior Citizen (Age > 55) vs Standard users
    if (withdrawTileSub) {
        withdrawTileSub.textContent = currentUserIsSenior
            ? "≤ ₹10k instant • > ₹10k approval"
            : "4-digit PIN protected";
    }
    if (transferTileSub) {
        transferTileSub.textContent = currentUserIsSenior
            ? "Limit: ₹50,000 / day (55+)"
            : "Limit: ₹1,00,000 / day";
    }
    if (withdrawCallout) {
        withdrawCallout.innerHTML = currentUserIsSenior
            ? "<strong>Senior Citizen Protection (55+):</strong> Withdrawals up to <strong>&#8377;10,000</strong> are instant with your 4-digit PIN. Above <strong>&#8377;10,000</strong> requires Bank Admin approval."
            : "Enter your 4-digit Transaction PIN to authorize an instant withdrawal.";
    }
    if (transferCallout) {
        transferCallout.innerHTML = currentUserIsSenior
            ? "<strong>Senior Citizen Protection (55+):</strong> Transfers above <strong>&#8377;25,000</strong> require Bank Admin approval. Daily limit is <strong>&#8377;50,000/day</strong>."
            : "Maximum transfer limit is <strong>&#8377;1,00,000 per day</strong>. 4-digit PIN required to authorize.";
    }
}

// Prevent future DOB selection on signup
const signupDobInput = document.getElementById("signup-dob");
if (signupDobInput) {
    const todayIST = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    signupDobInput.setAttribute("max", todayIST);
}

// Keep Area PIN code strictly 6 numeric digits
const signupPinCodeInput = document.getElementById("signup-pincode");
if (signupPinCodeInput) {
    signupPinCodeInput.addEventListener("input", function () {
        signupPinCodeInput.value = signupPinCodeInput.value.replace(/\D/g, "").slice(0, 6);
    });
}

// Keep Transaction PIN fields strictly 4 numeric digits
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
    currentUserProfile = user;
    userNameEl.textContent = user.fullName;
    if (navUserNameEl) navUserNameEl.textContent = user.fullName;
    if (navUserInitialsEl) navUserInitialsEl.textContent = getInitials(user.fullName);
    if (dropdownUserNameEl) dropdownUserNameEl.textContent = user.fullName;
    if (dropdownUserEmailEl) dropdownUserEmailEl.textContent = user.email || "";
    if (cardHolderNameEl) cardHolderNameEl.textContent = user.fullName.toUpperCase();

    if (dropdownUserKycEl) {
        const kycParts = [];
        if (user.dateOfBirth) kycParts.push("DOB: " + user.dateOfBirth);
        if (user.areaPinCode) kycParts.push("PIN: " + user.areaPinCode);
        if (kycParts.length > 0) {
            dropdownUserKycEl.textContent = kycParts.join(" • ");
            dropdownUserKycEl.style.display = "block";
        } else {
            dropdownUserKycEl.style.display = "none";
        }
    }

    currentUserHasPin = Boolean(user.hasPin);
    currentUserIsAdmin = Boolean(user.isAdmin);
    currentUserIsSenior = Boolean(user.isSeniorCitizen);
    updateRoleAndSecurityUI();
}

function clearSessionAndShowLogin(noticeText) {
    currentUserId = null;
    currentUserProfile = null;
    currentAccountNumber = null;
    currentBalanceValue = 0;
    currentUserHasPin = false;
    currentUserIsAdmin = false;
    currentUserIsSenior = false;
    isBalanceHidden = false;
    allTransactions = [];
    sessionStorage.removeItem("secureBankUser");
    sessionStorage.removeItem("secureBankToken");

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
    if (seniorProtectionBanner) seniorProtectionBanner.style.display = "none";
    if (seniorRoleBadge) seniorRoleBadge.style.display = "none";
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
    const token = sessionStorage.getItem("secureBankToken");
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
            sessionStorage.setItem("secureBankUser", JSON.stringify(freshUser));
            populateUserUI(freshUser);
            if (currentUserIsAdmin) {
                loadAdminPendingDeposits();
            }
        }
    } catch (err) {
        // Ignore transient network hiccup on refresh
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
        authSubtext.textContent = "Complete your KYC details to open your digital banking account.";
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
// 1. SIGN UP (Includes DOB, Address & Area PIN Code)
// =========================================================
signupForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const fullName = document.getElementById("signup-name").value.trim();
    const email = document.getElementById("signup-email").value.trim();
    const dateOfBirth = document.getElementById("signup-dob").value;
    const areaPinCode = document.getElementById("signup-pincode").value.trim();
    const address = document.getElementById("signup-address").value.trim();
    const password = document.getElementById("signup-password").value;
    const btn = document.getElementById("signup-submit-btn");

    if (!fullName || !email) {
        setStatusMsg(signupMessage, "Full name and email address are required.", false);
        return;
    }
    if (!dateOfBirth) {
        setStatusMsg(signupMessage, "Please select your date of birth.", false);
        return;
    }
    if (!/^\d{6}$/.test(areaPinCode)) {
        setStatusMsg(signupMessage, "Area PIN code must be exactly 6 digits.", false);
        return;
    }
    if (!address) {
        setStatusMsg(signupMessage, "Residential address is required.", false);
        return;
    }
    if (password.length < 6) {
        setStatusMsg(signupMessage, "Password must be at least 6 characters long.", false);
        return;
    }

    setButtonLoading(btn, true);
    try {
        const response = await fetch("/api/users/signup", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                fullName,
                email,
                dateOfBirth,
                address,
                areaPinCode,
                password
            })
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
                dateOfBirth: data.dateOfBirth || null,
                address: data.address || null,
                areaPinCode: data.areaPinCode || null,
                age: data.age || null,
                isSeniorCitizen: Boolean(data.isSeniorCitizen),
                hasPin: Boolean(data.hasPin),
                isAdmin: Boolean(data.isAdmin)
            };
            sessionStorage.setItem("secureBankUser", JSON.stringify(userObj));
            sessionStorage.setItem("secureBankToken", data.token);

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
// 4. LOAD ACCOUNT, PASSBOOK, APPROVAL REQUESTS & ADMIN QUEUE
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
            transactionListEl.innerHTML = '<tr><td colspan="4" class="empty-row">Open a bank account above to start transacting.</td></tr>';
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

function buildRequestDetailsHTML(req) {
    const reqType = (req.requestType || "DEPOSIT").toUpperCase();
    const typeClass = reqType.toLowerCase();
    let detailText = "Account: " + escapeHtml(req.accountNumber);
    if (reqType === "TRANSFER" && req.toAccountNumber) {
        detailText = escapeHtml(req.accountNumber) + " &rarr; " + escapeHtml(req.toAccountNumber);
    }
    const remarkHtml = req.remark
        ? '<div class="tx-remark">Note: ' + escapeHtml(req.remark) + "</div>"
        : "";

    return '<div><span class="req-type-pill ' + typeClass + '">' + escapeHtml(reqType) + "</span>" +
        '<span class="tx-counterparty">' + detailText + "</span></div>" + remarkHtml;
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
            const dateText = formatIST(req.requestedAt);
            const statusLower = (req.status || "PENDING").toLowerCase();
            const isDeposit = (req.requestType || "DEPOSIT").toUpperCase() === "DEPOSIT";
            const amtClass = isDeposit ? "amount-credit" : "amount-debit";
            const sign = isDeposit ? "+" : "-";

            row.innerHTML =
                "<td>" + buildRequestDetailsHTML(req) + "</td>" +
                '<td class="' + amtClass + '">' + sign + "&#8377;" + formatINR(req.amount) + "</td>" +
                '<td><span class="status-pill ' + escapeHtml(statusLower) + '">' + escapeHtml(req.status) + "</span></td>" +
                "<td>" + escapeHtml(dateText) + "</td>";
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
            adminPendingListEl.innerHTML = '<tr><td colspan="5" class="empty-row">No pending approval requests right now.</td></tr>';
            return;
        }

        pendingList.forEach(function (req) {
            const row = document.createElement("tr");
            const dateText = formatIST(req.requestedAt);
            const isDeposit = (req.requestType || "DEPOSIT").toUpperCase() === "DEPOSIT";

            const nameTd = document.createElement("td");
            nameTd.textContent = req.userName;

            const detailsTd = document.createElement("td");
            detailsTd.innerHTML = buildRequestDetailsHTML(req);

            const amtTd = document.createElement("td");
            amtTd.className = isDeposit ? "amount-credit" : "amount-debit";
            amtTd.innerHTML = (isDeposit ? "+" : "-") + "&#8377;" + formatINR(req.amount);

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
            row.appendChild(detailsTd);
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

function getDefaultCounterparty(tx) {
    if (tx.counterparty && tx.counterparty.trim()) return tx.counterparty.trim();
    if (tx.type === "DEPOSIT") return "Self Deposit";
    if (tx.type === "WITHDRAW") return "Self Withdrawal";
    if (tx.type === "TRANSFER_SENT") return "Outgoing Transfer";
    if (tx.type === "TRANSFER_RECEIVED") return "Incoming Transfer";
    return "-";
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
        const counterparty = getDefaultCounterparty(tx).toLowerCase();
        const remark = (tx.remark || "").toLowerCase();
        const amountStr = String(tx.amount);
        const dateStr = formatIST(tx.timestamp).toLowerCase();
        return label.includes(query)
            || counterparty.includes(query)
            || remark.includes(query)
            || amountStr.includes(query)
            || dateStr.includes(query);
    });
}

function renderTransactions() {
    const transactions = getFilteredTransactions();
    transactionListEl.innerHTML = "";

    if (transactions.length === 0) {
        transactionListEl.innerHTML = '<tr><td colspan="4" class="empty-row">No matching transactions found.</td></tr>';
        return;
    }

    transactions.forEach(function (tx) {
        const row = document.createElement("tr");
        const dateText = formatIST(tx.timestamp);

        const isCredit = tx.type === "DEPOSIT" || tx.type === "TRANSFER_RECEIVED";
        const badgeClass = isCredit ? "tx-badge credit" : "tx-badge debit";
        const amountClass = isCredit ? "amount-credit" : "amount-debit";
        const sign = isCredit ? "+" : "-";
        const arrow = isCredit ? "&#8595;" : "&#8593;";
        const label = tx.type.replace("_", " ");
        const counterpartyText = getDefaultCounterparty(tx);
        const remarkHtml = tx.remark
            ? '<div class="tx-remark">Note: ' + escapeHtml(tx.remark) + "</div>"
            : "";

        row.innerHTML =
            '<td><span class="' + badgeClass + '">' + arrow + " " + escapeHtml(label) + "</span></td>" +
            '<td><div class="tx-counterparty">' + escapeHtml(counterpartyText) + "</div>" + remarkHtml + "</td>" +
            '<td class="' + amountClass + '">' + sign + "&#8377;" + formatINR(tx.amount) + "</td>" +
            "<td>" + escapeHtml(dateText) + "</td>";

        transactionListEl.appendChild(row);
    });
}

// =========================================================
// 4.5 FILTER, SEARCH, CSV EXPORT & PRINTABLE PDF STATEMENT
// =========================================================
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

        let csvContent = "Type,Counterparty,Remark,Amount (INR),Date & Time (IST)\n";
        list.forEach(function (tx) {
            const label = tx.type.replace("_", " ");
            const counterparty = getDefaultCounterparty(tx).replace(/"/g, '""');
            const remark = (tx.remark || "-").replace(/"/g, '""');
            const isCredit = tx.type === "DEPOSIT" || tx.type === "TRANSFER_RECEIVED";
            const signedAmount = (isCredit ? "+" : "-") + Number(tx.amount).toFixed(2);
            const dateText = formatIST(tx.timestamp);
            csvContent += '"' + label + '","' + counterparty + '","' + remark + '","' + signedAmount + '","' + dateText + '"\n';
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

const downloadPdfBtn = document.getElementById("download-pdf-btn");
if (downloadPdfBtn) {
    downloadPdfBtn.addEventListener("click", function () {
        const list = getFilteredTransactions();
        if (!currentAccountNumber) {
            showToast("Please open a bank account first!", false);
            return;
        }

        const printWindow = window.open("", "_blank", "width=940,height=740");
        if (!printWindow) {
            showToast("Popup blocked! Please allow popups to download PDF statement.", false);
            return;
        }

        let totalCredits = 0;
        let totalDebits = 0;
        let rowsHtml = "";

        if (list.length === 0) {
            rowsHtml = '<tr><td colspan="5" style="text-align:center;color:#64748b;padding:24px;">No transactions found for the selected filter.</td></tr>';
        } else {
            list.forEach(function (tx) {
                const isCredit = tx.type === "DEPOSIT" || tx.type === "TRANSFER_RECEIVED";
                if (isCredit) totalCredits += Number(tx.amount || 0);
                else totalDebits += Number(tx.amount || 0);

                const sign = isCredit ? "+" : "-";
                const amtColor = isCredit ? "#15803d" : "#b91c1c";
                const label = tx.type.replace("_", " ");
                const counterparty = getDefaultCounterparty(tx);
                const remark = tx.remark || "-";
                const dateText = formatIST(tx.timestamp);

                rowsHtml +=
                    "<tr>" +
                    "<td><strong>" + escapeHtml(label) + "</strong></td>" +
                    "<td>" + escapeHtml(counterparty) + "</td>" +
                    "<td>" + escapeHtml(remark) + "</td>" +
                    '<td style="text-align:right;font-weight:700;color:' + amtColor + ';">' + sign + "&#8377;" + formatINR(tx.amount) + "</td>" +
                    "<td>" + escapeHtml(dateText) + "</td>" +
                    "</tr>";
            });
        }

        const user = currentUserProfile || {};
        const fullAddress = [user.address, user.areaPinCode ? "PIN: " + user.areaPinCode : ""]
            .filter(Boolean)
            .join(", ") || "Not Provided";

        const statementHtml =
            '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">' +
            "<title>SecureBank Statement - " + escapeHtml(currentAccountNumber) + "</title>" +
            "<style>" +
            "body{font-family:'Segoe UI',Arial,sans-serif;color:#0f172a;margin:0;padding:32px;background:#ffffff;}" +
            ".hdr{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #0a192f;padding-bottom:16px;margin-bottom:22px;}" +
            ".brand{font-size:24px;font-weight:800;color:#0a192f;letter-spacing:-0.02em;}" +
            ".brand-sub{font-size:11px;letter-spacing:0.14em;color:#1d4ed8;font-weight:700;margin-top:2px;}" +
            ".stmt-meta{text-align:right;font-size:12px;color:#475569;line-height:1.6;}" +
            ".info-grid{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:20px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:16px;font-size:13px;}" +
            ".info-row{margin-bottom:6px;} .info-row span{color:#64748b;}" +
            ".summary-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:22px;}" +
            ".sum-box{border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;}" +
            ".sum-lbl{font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.06em;}" +
            ".sum-val{font-size:18px;font-weight:800;margin-top:4px;}" +
            "table{width:100%;border-collapse:collapse;font-size:12.5px;}" +
            "thead th{background:#0a192f;color:#ffffff;text-align:left;padding:10px;font-size:11px;text-transform:uppercase;letter-spacing:0.06em;}" +
            "tbody td{padding:10px;border-bottom:1px solid #e2e8f0;vertical-align:top;}" +
            "tbody tr:nth-child(even){background:#f8fafc;}" +
            ".footer{margin-top:28px;padding-top:12px;border-top:1px solid #e2e8f0;font-size:11px;color:#64748b;display:flex;justify-content:space-between;}" +
            ".print-bar{margin-bottom:18px;display:flex;justify-content:flex-end;gap:10px;}" +
            ".print-btn{background:#1d4ed8;color:#fff;border:none;padding:9px 18px;border-radius:8px;font-size:13px;font-weight:600;cursor:pointer;}" +
            "@media print{.print-bar{display:none;} body{padding:12px;}}" +
            "</style></head><body>" +
            '<div class="print-bar"><button class="print-btn" onclick="window.print()">Print / Save as PDF</button></div>' +
            '<div class="hdr">' +
            '<div><div class="brand">SecureBank</div><div class="brand-sub">OFFICIAL ACCOUNT STATEMENT</div></div>' +
            '<div class="stmt-meta"><strong>Generated On:</strong> ' + escapeHtml(getCurrentISTString()) + "<br>" +
            "<strong>Account No:</strong> " + escapeHtml(currentAccountNumber) + "</div></div>" +
            '<div class="info-grid"><div>' +
            '<div class="info-row"><span>Account Holder:</span> <strong>' + escapeHtml(user.fullName || "-") + "</strong></div>" +
            '<div class="info-row"><span>Email:</span> ' + escapeHtml(user.email || "-") + "</div>" +
            '<div class="info-row"><span>Date of Birth:</span> ' + escapeHtml(user.dateOfBirth || "Not Provided") + "</div>" +
            "</div><div>" +
            '<div class="info-row"><span>Address:</span> ' + escapeHtml(fullAddress) + "</div>" +
            '<div class="info-row"><span>Account Tier:</span> ' + (currentUserIsSenior ? "<strong>Senior Citizen Shield (55+)</strong>" : "Standard Digital Savings") + "</div>" +
            '<div class="info-row"><span>Total Records:</span> ' + list.length + "</div>" +
            "</div></div>" +
            '<div class="summary-grid">' +
            '<div class="sum-box"><div class="sum-lbl">Available Balance</div><div class="sum-val">&#8377;' + formatINR(currentBalanceValue) + "</div></div>" +
            '<div class="sum-box"><div class="sum-lbl">Total Credits (Shown)</div><div class="sum-val" style="color:#15803d;">+&#8377;' + formatINR(totalCredits) + "</div></div>" +
            '<div class="sum-box"><div class="sum-lbl">Total Debits (Shown)</div><div class="sum-val" style="color:#b91c1c;">-&#8377;' + formatINR(totalDebits) + "</div></div>" +
            "</div>" +
            "<table><thead><tr><th>Type</th><th>Counterparty</th><th>Remark</th><th style=\"text-align:right;\">Amount (INR)</th><th>Date &amp; Time (IST)</th></tr></thead>" +
            "<tbody>" + rowsHtml + "</tbody></table>" +
            '<div class="footer"><span>This is a computer-generated statement from SecureBank Digital Banking.</span><span>All timestamps in IST (Asia/Kolkata)</span></div>' +
            "</body></html>";

        printWindow.document.open();
        printWindow.document.write(statementHtml);
        printWindow.document.close();
        printWindow.focus();
        setTimeout(function () {
            printWindow.print();
        }, 350);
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
// 6. DEPOSIT, WITHDRAW, TRANSFER (4-Digit PIN + Optional Remark)
// =========================================================
depositForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (!currentAccountNumber) {
        showToast("Please open a bank account first!", false);
        return;
    }

    const amount = Number(document.getElementById("deposit-amount").value);
    const remark = document.getElementById("deposit-remark").value.trim();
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
            body: JSON.stringify({ accountNumber: currentAccountNumber, amount, pin, remark })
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
    const remark = document.getElementById("withdraw-remark").value.trim();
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
            body: JSON.stringify({ accountNumber: currentAccountNumber, amount, pin, remark })
        });
        const resultText = await response.text();
        if (response.ok) {
            showToast(resultText, true);
            withdrawForm.reset();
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

transferForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (!currentAccountNumber) {
        showToast("Please open a bank account first!", false);
        return;
    }

    const toAccountNumber = document.getElementById("transfer-to").value.trim();
    const amount = Number(document.getElementById("transfer-amount").value);
    const remark = document.getElementById("transfer-remark").value.trim();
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
                pin: pin,
                remark: remark
            })
        });
        const resultText = await response.text();
        if (response.ok) {
            showToast(resultText, true);
            transferForm.reset();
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
                const stored = sessionStorage.getItem("secureBankUser");
                if (stored) {
                    const u = JSON.parse(stored);
                    u.hasPin = true;
                    sessionStorage.setItem("secureBankUser", JSON.stringify(u));
                    currentUserProfile = u;
                }
                updateRoleAndSecurityUI();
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
// 10. RESTORE SESSION ON PAGE REFRESH (Tab-Isolated Session)
// =========================================================
// Clear any legacy localStorage tokens from older sessions
localStorage.removeItem("secureBankUser");
localStorage.removeItem("secureBankToken");

const savedUser = sessionStorage.getItem("secureBankUser");
const savedToken = sessionStorage.getItem("secureBankToken");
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
    sessionStorage.removeItem("secureBankUser");
    sessionStorage.removeItem("secureBankToken");
}