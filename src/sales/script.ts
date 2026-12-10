
import { invoke } from "@tauri-apps/api/core";
import { requireUser, isAdmin } from "../utils/auth";
import { mustGet } from "../utils/utils";

interface SalesBucket {
    label: string;
    full_label: string;
    total: string;
}

interface TopProduct {
    product: string;
    quantity: string;
    revenue: string;
}

interface SalesSummary {
    range_start: string;
    range_end: string;
    order_count: number;
    total_sales: string;
    items_sold: string;
    average_order: string;
    discount_total: string;
    cash_total: string;
    card_total: string;
    qr_total: string;
    buckets: SalesBucket[];
    top_products: TopProduct[];
    expenses_total: string;
    cash_in_hand: string;
}

type ReportRange = "daily" | "weekly" | "monthly" | "yearly";

// ---------- Authentication ----------

const user = await requireUser();

if (!isAdmin(user)) {
    document.body.textContent = "Only an administrator can access sales analytics.";
    throw new Error("Administrator access required");
}

// ---------- DOM elements ----------

const reportDate = mustGet<HTMLInputElement>("#reportDate");
const reportPeriod = mustGet<HTMLElement>("#reportPeriod");
const errorMessage = mustGet<HTMLElement>("#errorMessage");

const totalSales = mustGet<HTMLElement>("#totalSales");
const totalOrders = mustGet<HTMLElement>("#totalOrders");
const itemsSold = mustGet<HTMLElement>("#itemsSold");
const averageOrder = mustGet<HTMLElement>("#averageOrder");

const salesChart = mustGet<HTMLElement>("#salesChart");

const paymentTotal = mustGet<HTMLElement>("#paymentTotal");
const cashTotal = mustGet<HTMLElement>("#cashTotal");
const cardTotal = mustGet<HTMLElement>("#cardTotal");
const qrTotal = mustGet<HTMLElement>("#qrTotal");

const paymentSegments =
    document.querySelectorAll<HTMLElement>(".payment-segment");

const topProductsBody =
    mustGet<HTMLTableSectionElement>("#topProductsBody");

const emptyProducts = mustGet<HTMLElement>("#emptyProducts");

const summarySales = mustGet<HTMLElement>("#summarySales");
const summaryDiscounts = mustGet<HTMLElement>("#summaryDiscounts");
const summaryExpenses = mustGet<HTMLElement>("#summaryExpenses");
const cashInHand = mustGet<HTMLElement>("#cashInHand");

const previousButton =
    mustGet<HTMLButtonElement>("#previousPeriod");

const nextButton =
    mustGet<HTMLButtonElement>("#nextPeriod");

const backButton =
    mustGet<HTMLButtonElement>("#backButton");

const periodButtons =
    document.querySelectorAll<HTMLButtonElement>(".period-button");

// ---------- State ----------

let currentRange: ReportRange = "daily";
let selectedDate = new Date();

let requestCounter = 0;

// ---------- Formatting ----------

function formatMoney(value: string | number): string {
    const amount = Number(value);

    return `Rs. ${amount.toLocaleString("en-LK", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    })}`;
}

function formatNumber(value: string | number): string {
    return Number(value).toLocaleString("en-LK", {
        maximumFractionDigits: 2
    });
}

function toISO(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function formatDate(date: string): string {
    const [year, month, day] = date.split("-").map(Number);

    return new Date(year, month - 1, day).toLocaleDateString(
        "en-LK",
        {
            day: "numeric",
            month: "short",
            year: "numeric"
        }
    );
}

// ---------- Reporting period navigation ----------

function movePeriod(direction: number): void {
    const date = new Date(selectedDate);

    switch (currentRange) {
        case "daily":
            date.setDate(date.getDate() + direction);
            break;

        case "weekly":
            date.setDate(date.getDate() + direction * 7);
            break;

        case "monthly":
            date.setDate(1);
            date.setMonth(date.getMonth() + direction);
            break;

        case "yearly":
            date.setFullYear(date.getFullYear() + direction);
            break;
    }

    const today = new Date();

    if (date > today) {
        selectedDate = new Date(today);
    } else {
        selectedDate = date;
    }

    void loadDashboard();
}

function updatePeriodLabel(data: SalesSummary): void {
    if (currentRange === "daily") {
        reportPeriod.textContent = formatDate(data.range_start);
    } else {
        reportPeriod.textContent =
            `${formatDate(data.range_start)} – ${formatDate(data.range_end)}`;
    }

    nextButton.disabled =
        data.range_end >= toISO(new Date());
}

// ---------- Backend ----------

async function getSalesSummary(): Promise<SalesSummary> {
    return invoke<SalesSummary>("get_sales_summary", {
        range: currentRange,
        date: toISO(selectedDate)
    });
}

// ---------- Main dashboard ----------

async function loadDashboard(): Promise<void> {
    const request = ++requestCounter;

    errorMessage.hidden = true;

    try {
        const data = await getSalesSummary();

        // Prevent an older request overwriting a newer selection.
        if (request !== requestCounter) return;

        updatePeriodLabel(data);

        renderStatistics(data);
        renderSalesChart(data);
        renderPayments(data);
        renderTopProducts(data);
        renderBusinessSummary(data);

    } catch (error) {
        if (request !== requestCounter) return;

        errorMessage.textContent = String(error);
        errorMessage.hidden = false;
    }
}

// ---------- Statistics ----------

function renderStatistics(data: SalesSummary): void {
    totalSales.textContent = formatMoney(data.total_sales);
    totalOrders.textContent = formatNumber(data.order_count);
    itemsSold.textContent = formatNumber(data.items_sold);
    averageOrder.textContent = formatMoney(data.average_order);
}

// ---------- Sales chart ----------

function renderSalesChart(data: SalesSummary): void {
    salesChart.replaceChildren();

    const values = data.buckets.map(bucket =>
        Math.max(0, Number(bucket.total))
    );

    const maxValue = Math.max(...values, 1);

    // Five reference lines.
    const grid = document.createElement("div");
    grid.className = "chart-grid";

    for (let i = 0; i < 5; i++) {
        const line = document.createElement("div");
        line.className = "chart-grid-line";
        grid.appendChild(line);
    }

    salesChart.appendChild(grid);

    const bars = document.createElement("div");
    bars.className = "chart-bars";

    data.buckets.forEach(bucket => {
        const value = Math.max(0, Number(bucket.total));

        const column = document.createElement("div");
        column.className = "chart-column";

        const amount = document.createElement("span");
        amount.className = "chart-tooltip";
        amount.textContent = formatMoney(value);

        const track = document.createElement("div");
        track.className = "chart-bar-track";

        const bar = document.createElement("div");
        bar.className = "chart-bar";

        const height = value > 0
            ? Math.max(2, (value / maxValue) * 100)
            : 0;

        bar.style.height = `${height}%`;

        if (value > 0) {
            bar.title = `${bucket.full_label}: ${formatMoney(value)}`;
        }

        const label = document.createElement("span");
        label.className = "chart-label";
        label.textContent = bucket.label;

        column.append(amount, track, label);
        track.appendChild(bar);

        column.addEventListener("mouseenter", () => {
            amount.style.opacity = "1";
        });

        column.addEventListener("mouseleave", () => {
            amount.style.opacity = "0";
        });

        bars.appendChild(column);
    });

    salesChart.append(grid, bars);
}

// ---------- Payment breakdown ----------

function renderPayments(data: SalesSummary): void {
    const cash = Number(data.cash_total);
    const card = Number(data.card_total);
    const qr = Number(data.qr_total);

    const total = cash + card + qr;

    paymentTotal.textContent = formatMoney(total);

    cashTotal.textContent = formatMoney(cash);
    cardTotal.textContent = formatMoney(card);
    qrTotal.textContent = formatMoney(qr);

    const values = [cash, card, qr];

    paymentSegments.forEach((segment, index) => {
        const percentage = total > 0
            ? (values[index] / total) * 100
            : 0;

        segment.style.width = `${percentage}%`;
    });
}

// ---------- Top products ----------

function renderTopProducts(data: SalesSummary): void {
    topProductsBody.replaceChildren();

    emptyProducts.hidden = data.top_products.length > 0;

    data.top_products.forEach((product, index) => {
        const row = document.createElement("tr");

        const nameCell = document.createElement("td");

        const name = document.createElement("span");
        name.className = "product-name";
        name.textContent = product.product;

        const rank = document.createElement("span");
        rank.className = "product-rank";
        rank.textContent = `#${index + 1}`;

        nameCell.append(rank, name);

        const quantityCell = document.createElement("td");
        quantityCell.textContent = formatNumber(product.quantity);

        const revenueCell = document.createElement("td");
        revenueCell.className = "product-revenue";
        revenueCell.textContent = formatMoney(product.revenue);

        row.append(nameCell, quantityCell, revenueCell);

        topProductsBody.appendChild(row);
    });
}

// ---------- Business summary ----------

function renderBusinessSummary(data: SalesSummary): void {
    summarySales.textContent = formatMoney(data.total_sales);

    summaryDiscounts.textContent =
        formatMoney(data.discount_total);

    summaryExpenses.textContent =
        formatMoney(data.expenses_total);

    cashInHand.textContent =
        formatMoney(data.cash_in_hand);
}

// ---------- Event listeners ----------

periodButtons.forEach(button => {
    button.addEventListener("click", () => {
        const range = button.dataset.range as ReportRange;

        currentRange = range;

        periodButtons.forEach(item => {
            item.classList.toggle("active", item === button);
        });

        void loadDashboard();
    });
});

previousButton.addEventListener("click", () => {
    movePeriod(-1);
});

nextButton.addEventListener("click", () => {
    movePeriod(1);
});

reportDate.addEventListener("change", () => {
    if (!reportDate.value) return;

    const [year, month, day] =
        reportDate.value.split("-").map(Number);

    selectedDate = new Date(year, month - 1, day);

    void loadDashboard();
});

backButton.addEventListener("click", () => {
    window.location.href = "../billing/page.html";
});

// ---------- Initialization ----------

reportDate.value = toISO(selectedDate);

void loadDashboard();
