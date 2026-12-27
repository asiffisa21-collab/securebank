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

const loginSection = document.getElementById("login-section");
const dashboardSection = document.getElementById("dashboard-section");
const loginForm = document.getElementById("login-form");
const message = document.getElementById("message");
const signupForm = document.getElementById("signup-form");
const signupMessage = document.getElementById("signup-message");

const userNameEl = document.getElementById("user-name");
const accountNumberEl = document.getElementById("account-number");
const accountBalanceEl = document.getElementById("account-balance");
const logoutBtn = document.getElementById("logout-btn");
const createAccountBtn = document.getElementById("create-account-btn");

const depositForm = document.getElementById("deposit-form");
const withdrawForm = document.getElementById("withdraw-form");
const transferForm = document.getElementById("transfer-form");
const transactionListEl = document.getElementById("transaction-list");
const dashboardMessage = document.getElementById("dashboard-message");

let currentUserId = null;
let currentAccountNumber = null;
let allTransactions = [];

// JWT Helper: Logout & Clear Session
function clearSessionAndShowLogin(noticeText) {
    currentUserId = null;
    currentAccountNumber = null;
    allTransactions = [];
    localStorage.removeItem("secureBankUser");
    localStorage.removeItem("secureBankToken");
    dashboardMessage.textContent = "";
    closeDrawer();
    dashboardSection.style.display = "none";
    loginSection.style.display = "block";
    loginForm.reset();

    if (noticeText) {
        message.style.color = "red";
        message.textContent = noticeText;
    }
}

// JWT Helper: Authenticated Fetch (automatically sends Bearer token)
async function authFetch(url, options) {
    const token = localStorage.getItem("secureBankToken");
    const fetchOptions = options ? Object.assign({}, options) : {};
    const headers = Object.assign({}, fetchOptions.headers || {});

    if (token) {
        headers["Authorization"] = "Bearer " + token;
    }
    fetchOptions.headers = headers;

    const response = await fetch(url, fetchOptions);

    // If JWT token is missing/expired/invalid, force re-login
    if (response.status === 401) {
        const errText = await response.clone().text();
        if (errText.toLowerCase().includes("token")) {
            clearSessionAndShowLogin("Session expired! Please log in again.");
        }
    }

    return response;
}

// 0. Sign Up (New User Register)
signupForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const fullName = document.getElementById("signup-name").value;
    const email = document.getElementById("signup-email").value;
    const password = document.getElementById("signup-password").value;

    const response = await fetch("/api/users/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            fullName: fullName,
            email: email,
            password: password
        })
    });

    if (response.ok) {
        signupMessage.style.color = "green";
        signupMessage.textContent = "Signup successful! Now you can login above.";
        signupForm.reset();
    } else {
        const errorText = await response.text();
        signupMessage.style.color = "red";
        signupMessage.textContent = errorText;
    }
});

// 1. Login
loginForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const email = document.getElementById("email").value;
    const password = document.getElementById("password").value;

    const response = await fetch("/api/users/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email, password: password })
    });

    if (response.ok) {
        const data = await response.json();
        currentUserId = data.id;
        message.textContent = "";

        // Save user info and JWT token in localStorage
        localStorage.setItem("secureBankUser", JSON.stringify({
            id: data.id,
            fullName: data.fullName,
            email: data.email
        }));
        localStorage.setItem("secureBankToken", data.token);

        loginSection.style.display = "none";
        dashboardSection.style.display = "block";
        userNameEl.textContent = data.fullName;

        loadAccount(currentUserId);
    } else {
        const errorText = await response.text();
        message.style.color = "red";
        message.textContent = errorText;
    }
});

// 2. Load Account Details & Balance
async function loadAccount(userId) {
    const response = await authFetch("/api/accounts/" + userId);

    if (response.ok) {
        const account = await response.json();
        currentAccountNumber = account.accountNumber;
        accountNumberEl.textContent = account.accountNumber;
        accountBalanceEl.textContent = account.balance;
        createAccountBtn.style.display = "none";
        loadTransactions(account.accountNumber);
    } else if (response.status !== 401) {
        currentAccountNumber = null;
        accountNumberEl.textContent = "No account found";
        accountBalanceEl.textContent = "0";
        createAccountBtn.style.display = "inline-block";
        transactionListEl.innerHTML = '<tr><td colspan="3">No transactions yet.</td></tr>';
    }
}

// 2.5. Load, Filter & Export Transaction History
async function loadTransactions(accountNumber) {
    const response = await authFetch("/api/accounts/" + accountNumber + "/transactions");

    if (response.ok) {
        allTransactions = await response.json();
        renderTransactions();
    }
}

function getFilteredTransactions() {
    const filterEl = document.getElementById("tx-filter");
    const filterValue = filterEl ? filterEl.value : "ALL";

    if (filterValue === "ALL") {
        return allTransactions;
    }
    if (filterValue === "TRANSFER") {
        return allTransactions.filter(function (tx) {
            return tx.type.startsWith("TRANSFER");
        });
    }
    return allTransactions.filter(function (tx) {
        return tx.type === filterValue;
    });
}

function renderTransactions() {
    const transactions = getFilteredTransactions();
    transactionListEl.innerHTML = "";

    if (transactions.length === 0) {
        transactionListEl.innerHTML = '<tr><td colspan="3">No transactions found.</td></tr>';
        return;
    }

    transactions.forEach(function (tx) {
        const row = document.createElement("tr");
        const dateText = new Date(tx.timestamp).toLocaleString();

        const isCredit = tx.type === "DEPOSIT" || tx.type === "TRANSFER_RECEIVED";
        const badgeClass = isCredit ? "tx-badge credit" : "tx-badge debit";
        const amountClass = isCredit ? "amount-credit" : "amount-debit";
        const sign = isCredit ? "+" : "-";
        const label = tx.type.replace("_", " ");

        row.innerHTML =
            '<td><span class="' + badgeClass + '">' + label + '</span></td>' +
            '<td class="' + amountClass + '">' + sign + '&#8377;' + Number(tx.amount).toFixed(2) + '</td>' +
            '<td>' + dateText + '</td>';

        transactionListEl.appendChild(row);
    });
}

// Filter dropdown change event
const txFilterEl = document.getElementById("tx-filter");
if (txFilterEl) {
    txFilterEl.addEventListener("change", function () {
        renderTransactions();
    });
}

// Download CSV button click event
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

        showToast("Statement downloaded!", true);
    });
}

// 2.8. Open a New Bank Account
createAccountBtn.addEventListener("click", async function () {
    const response = await authFetch("/api/accounts/create/" + currentUserId, {
        method: "POST"
    });

    if (response.ok) {
        dashboardMessage.style.color = "green";
        dashboardMessage.textContent = "Bank account opened successfully!";
        loadAccount(currentUserId);
    } else {
        const errorText = await response.text();
        dashboardMessage.style.color = "red";
        dashboardMessage.textContent = errorText;
    }
});

// Toast Notification Helper (Auto-hides after 3.5 seconds)
let toastTimer = null;

function showToast(text, isSuccess) {
    dashboardMessage.style.color = isSuccess ? "#15803d" : "#b91c1c";
    dashboardMessage.textContent = text;

    if (toastTimer) {
        clearTimeout(toastTimer);
    }

    toastTimer = setTimeout(function () {
        dashboardMessage.textContent = "";
    }, 3500);
}

// 3. Deposit Money
depositForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const amount = Number(document.getElementById("deposit-amount").value);

    const response = await authFetch("/api/accounts/deposit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            accountNumber: currentAccountNumber,
            amount: amount
        })
    });

    const resultText = await response.text();

    if (response.ok) {
        showToast(resultText, true);
        depositForm.reset();
        closeDrawer();
        loadAccount(currentUserId);
    } else {
        showToast(resultText, false);
    }
});

// 4. Withdraw Money
withdrawForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const amount = Number(document.getElementById("withdraw-amount").value);

    const response = await authFetch("/api/accounts/withdraw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            accountNumber: currentAccountNumber,
            amount: amount
        })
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
});

// 4.5. Transfer Money
transferForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const toAccountNumber = document.getElementById("transfer-to").value.trim();
    const amount = Number(document.getElementById("transfer-amount").value);

    const response = await authFetch("/api/accounts/transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            fromAccountNumber: currentAccountNumber,
            toAccountNumber: toAccountNumber,
            amount: amount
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
});

// 5. Logout
logoutBtn.addEventListener("click", function () {
    clearSessionAndShowLogin("");
});

// 6. Auth Slide Switcher (Login & Sign Up)
const tabLogin = document.getElementById("tab-login");
const tabSignup = document.getElementById("tab-signup");
const loginBox = document.getElementById("login-box");
const signupBox = document.getElementById("signup-box");

function showAuthPanel(panelName) {
    if (panelName === "login") {
        tabLogin.classList.add("active");
        tabSignup.classList.remove("active");
        signupBox.classList.remove("active-panel");
        loginBox.classList.add("active-panel");
    } else {
        tabSignup.classList.add("active");
        tabLogin.classList.remove("active");
        loginBox.classList.remove("active-panel");
        signupBox.classList.add("active-panel");
    }
}

tabLogin.addEventListener("click", function () {
    showAuthPanel("login");
});

tabSignup.addEventListener("click", function () {
    showAuthPanel("signup");
});

// Trigger slide switcher from navbar and hero buttons
document.querySelectorAll('a[href="#login-box"]').forEach(function (link) {
    link.addEventListener("click", function () {
        showAuthPanel("login");
    });
});

document.querySelectorAll('a[href="#signup-box"]').forEach(function (link) {
    link.addEventListener("click", function () {
        showAuthPanel("signup");
    });
});

// 7. Dashboard Slide-In Drawer
const drawerOverlay = document.getElementById("drawer-overlay");
const actionDrawer = document.getElementById("action-drawer");
const drawerTitle = document.getElementById("drawer-title");
const closeDrawerBtn = document.getElementById("close-drawer-btn");
const drawerPanels = document.querySelectorAll(".drawer-panel");

const drawerTitles = {
    "deposit-panel": "Deposit Money",
    "withdraw-panel": "Withdraw Money",
    "transfer-panel": "Transfer Money"
};

function openDrawer(panelId) {
    dashboardMessage.textContent = "";
    drawerPanels.forEach(function (panel) {
        panel.classList.remove("active-drawer-panel");
    });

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
}

document.querySelectorAll(".open-drawer-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
        openDrawer(btn.getAttribute("data-panel"));
    });
});

closeDrawerBtn.addEventListener("click", closeDrawer);
drawerOverlay.addEventListener("click", closeDrawer);

// 8. Restore Login Session on Page Refresh (Only if valid JWT token exists)
const savedUser = localStorage.getItem("secureBankUser");
const savedToken = localStorage.getItem("secureBankToken");
if (savedUser && savedToken) {
    const user = JSON.parse(savedUser);
    currentUserId = user.id;
    loginSection.style.display = "none";
    dashboardSection.style.display = "block";
    userNameEl.textContent = user.fullName;
    loadAccount(currentUserId);
} else {
    localStorage.removeItem("secureBankUser");
    localStorage.removeItem("secureBankToken");
}

// 9. Change Password
const changePasswordForm = document.getElementById("change-password-form");
if (changePasswordForm) {
    changePasswordForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const savedUserStr = localStorage.getItem("secureBankUser");
        if (!savedUserStr) {
            showToast("Please log in again!", false);
            return;
        }

        const savedUser = JSON.parse(savedUserStr);
        const currentPassword = document.getElementById("current-password").value;
        const newPassword = document.getElementById("new-password").value;

        const response = await authFetch("/api/users/change-password", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                email: savedUser.email,
                currentPassword: currentPassword,
                newPassword: newPassword
            })
        });

        const resultText = await response.text();
        if (response.ok) {
            showToast(resultText, true);
            changePasswordForm.reset();
        } else {
            showToast(resultText, false);
        }
    });
}