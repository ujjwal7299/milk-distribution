import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { AuthService } from '../../auth/services/auth.service';
import { CustomerReport, CustomerReportDay, ReportCustomer } from '../models/customer-report.model';
import { CustomerReportService } from '../services/customer-report.service';

@Component({
	selector: 'app-reports-page',
	standalone: true,
	imports: [CommonModule, FormsModule],
	template: `
		<div class="page-header">
			<div><h1>Customer Reports</h1><p>Daily milk, collections and remaining balance for the last 45 days.</p></div>
		</div>

		<div class="report-layout">
			<section class="customer-list">
				<div class="list-heading"><h2>Customers</h2><span>{{customers.length}}</span></div>
				<input class="search" type="search" [(ngModel)]="searchText" (input)="searchCustomers()" placeholder="Search name or mobile">
				<div class="loading" *ngIf="listLoading">Loading customers…</div>
				<div class="empty" *ngIf="!listLoading && customers.length === 0">No customers found.</div>
				<div class="customer-item" *ngFor="let customer of customers" [class.selected]="selectedId === customer.id">
					<div class="identity"><strong>{{customer.name}}</strong><span>{{customer.mobile}}</span></div>
					<button type="button" (click)="viewReport(customer)" [disabled]="reportLoading && selectedId === customer.id">{{selectedId === customer.id ? 'Viewing' : 'View details'}}</button>
				</div>
			</section>

			<section class="report-detail">
				<div class="empty-detail" *ngIf="!report && !reportLoading">Select a customer to view their 45-day report.</div>
				<div class="loading" *ngIf="reportLoading">Loading 45-day report…</div>
				<ng-container *ngIf="report && !reportLoading">
					<div class="report-header">
						<div>
							<h2>{{report.customer.name}}</h2>
							<p>{{report.customer.mobile}} · {{report.customer.address || 'No address'}} · {{report.period_start}} to {{report.period_end}}</p>
						</div>
						<div class="report-actions">
							<button type="button" class="whatsapp" (click)="sendViaWhatsApp()">Send via WhatsApp</button>
							<button type="button" class="download" (click)="downloadPdf()" [disabled]="downloading">{{downloading ? 'Preparing PDF…' : 'Download PDF'}}</button>
						</div>
					</div>

					<div class="summary">
						<article><span>Opening balance</span><strong>₹{{report.opening_balance | number:'1.2-2'}}</strong></article>
						<article><span>Milk taken</span><strong>{{report.total_milk_liters | number:'1.0-3'}} L</strong></article>
						<article><span>Milk charges</span><strong>₹{{report.total_milk_amount | number:'1.2-2'}}</strong></article>
						<article><span>Paid in period</span><strong>₹{{report.total_paid | number:'1.2-2'}}</strong></article>
						<article><span>Remaining balance</span><strong>₹{{report.closing_balance | number:'1.2-2'}}</strong></article>
					</div>

					<div class="table-wrap">
						<table>
							<thead><tr><th>Date</th><th>Milk taken</th><th>Milk charge</th><th>Paid</th><th>Remaining balance</th><th>Payment method / reference</th></tr></thead>
							<tbody>
								<tr *ngFor="let day of report.days">
									<td>{{day.date | date:'EEE, d MMM'}}</td>
									<td>{{day.milk_quantity_liters | number:'1.0-3'}} L</td>
									<td>₹{{day.milk_amount | number:'1.2-2'}}</td>
									<td>₹{{day.paid_amount | number:'1.2-2'}}</td>
									<td>₹{{day.remaining_balance | number:'1.2-2'}}</td>
									<td>{{paymentDescription(day)}}</td>
								</tr>
							</tbody>
						</table>
					</div>
				</ng-container>
				<p class="error" *ngIf="error">{{error}}</p>
			</section>
		</div>`,
	styles: [
		`.page-header h1{margin:0;letter-spacing:-0.015em}.page-header p{margin:6px 0 0;color:var(--muted)}`,
		`.report-layout{display:grid;grid-template-columns:320px minmax(0,1fr);gap:16px;margin-top:20px;align-items:start}`,
		`.customer-list,.report-detail{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:18px;min-width:0;box-shadow:var(--shadow-sm)}`,
		`.list-heading,.report-header{display:flex;justify-content:space-between;align-items:center;gap:12px}.list-heading h2,.report-header h2{margin:0}.list-heading span{color:var(--muted)}`,
		`.search{width:100%;height:42px;margin:12px 0;border:1px solid var(--border-strong);border-radius:10px;padding:0 12px;background:white}`,
		`.customer-item{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:11px 6px;border-top:1px solid #edf2ef;border-radius:8px}.customer-item.selected{background:var(--brand-soft)}.identity{display:grid;gap:3px;min-width:0}.identity span,.report-header p{color:var(--muted);font-size:13px;margin:0}.report-actions{display:flex;gap:8px;flex-wrap:wrap}.customer-item button,.download,.whatsapp{flex:0 0 auto;border:1px solid var(--border-strong);border-radius:10px;background:white;color:var(--brand);padding:9px 12px;font-weight:650;cursor:pointer}.download{background:var(--brand);color:white;border-color:var(--brand)}.whatsapp{background:#25d366;color:#0b2d1b;border-color:#20bd5a}.customer-item button:disabled,.download:disabled{opacity:.55;cursor:wait}`,
		`.report-header{align-items:flex-start}.report-header h2{margin-bottom:5px}.summary{display:grid;grid-template-columns:repeat(5,minmax(110px,1fr));gap:10px;margin:18px 0}.summary article{border:1px solid var(--border);background:var(--surface-muted);border-radius:10px;padding:12px;display:grid;gap:6px}.summary span{font-size:12px;color:var(--muted)}.summary strong{font-size:18px}`,
		`.table-wrap{overflow:auto;-webkit-overflow-scrolling:touch;border:1px solid var(--border);border-radius:12px}table{width:100%;border-collapse:collapse;min-width:760px}th,td{text-align:left;padding:10px 12px;border-bottom:1px solid #edf2ef;white-space:nowrap}th{background:var(--surface-muted);color:var(--muted);font-size:12px}td{font-size:13px}tbody tr:last-child td{border-bottom:0}tbody tr:hover{background:#f9fcfa}`,
		`.loading,.empty,.empty-detail{padding:24px;text-align:center;color:var(--muted)}.error{color:var(--danger);padding:10px}`,
		`@media(max-width:1050px){.summary{grid-template-columns:repeat(3,1fr)}}@media(max-width:760px){.page-header h1{font-size:24px}.report-layout{grid-template-columns:1fr;margin-top:16px}.customer-list,.report-detail{padding:14px}.search{height:44px}.customer-item button{min-height:40px}.summary{grid-template-columns:repeat(2,1fr)}.summary article:last-child{grid-column:1 / -1}.report-header{flex-direction:column;align-items:stretch}.report-actions{width:100%;display:grid;grid-template-columns:1fr 1fr}.download,.whatsapp{width:100%;min-height:44px}.customer-list{max-height:300px;overflow:auto}}`
	]
})
export class ReportsPageComponent implements OnInit {
	private api = inject(CustomerReportService);
	private auth = inject(AuthService);
	private cdr = inject(ChangeDetectorRef);
	customers: ReportCustomer[] = [];
	report: CustomerReport | null = null;
	selectedId = '';
	searchText = '';
	error = '';
	listLoading = false;
	reportLoading = false;
	downloading = false;
	private searchTimer?: ReturnType<typeof setTimeout>;

	ngOnInit(): void { this.loadCustomers(); }

	loadCustomers(): void {
		this.listLoading = true;
		this.api.list(this.searchText.trim()).subscribe({
			next: result => { this.customers = result.data || []; this.listLoading = false; this.cdr.markForCheck(); },
			error: () => { this.customers = []; this.listLoading = false; this.cdr.markForCheck(); }
		});
	}

	searchCustomers(): void {
		clearTimeout(this.searchTimer);
		this.searchTimer = setTimeout(() => this.loadCustomers(), 250);
	}

	viewReport(customer: ReportCustomer): void {
		this.selectedId = customer.id;
		this.report = null;
		this.error = '';
		this.reportLoading = true;
		this.api.detail(customer.id).subscribe({
			next: result => { this.report = result.data; this.reportLoading = false; this.cdr.markForCheck(); },
			error: err => { this.error = err.error?.message || 'Unable to load customer report.'; this.reportLoading = false; this.cdr.markForCheck(); }
		});
	}

	paymentDescription(day: CustomerReportDay): string {
		return day.payments.map(payment => {
			const method = payment.payment_method || 'Payment';
			return payment.transaction_reference ? `${method}: ${payment.transaction_reference}` : method;
		}).join(', ') || '—';
	}

	downloadPdf(): void {
		if (!this.report || this.downloading) return;
		this.downloading = true;
		try {
			const report = this.report;
			const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
			doc.setFontSize(18);
			doc.text('Customer 45-Day Statement', 14, 17);
			doc.setFontSize(10);
			doc.text(`Customer: ${report.customer.name} | Mobile: ${report.customer.mobile}`, 14, 25);
			doc.text(`Period: ${report.period_start} to ${report.period_end}`, 14, 31);
			doc.text(`Opening balance: INR ${this.money(report.opening_balance_paise)} | Milk: ${report.total_milk_liters.toFixed(3)} L | Charges: INR ${this.money(report.total_milk_amount_paise)} | Paid: INR ${this.money(report.total_paid_paise)} | Closing balance: INR ${this.money(report.closing_balance_paise)}`, 14, 38);
			autoTable(doc, {
				startY: 44,
				head: [['Date', 'Milk taken (L)', 'Milk charge (INR)', 'Paid (INR)', 'Remaining balance (INR)', 'Payment method / reference']],
				body: report.days.map(day => [
					day.date,
					day.milk_quantity_liters.toFixed(3),
					this.money(day.milk_amount_paise),
					this.money(day.paid_paise),
					this.money(day.remaining_balance_paise),
					this.paymentDescription(day),
				]),
				styles: { fontSize: 8, cellPadding: 2.2 },
				headStyles: { fillColor: [29, 117, 84] },
				margin: { left: 14, right: 14 }
			});
			const safeName = report.customer.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'customer';
			doc.save(`${safeName}-45-day-statement-${report.period_end}.pdf`);
		} finally {
			this.downloading = false;
			this.cdr.markForCheck();
		}
	}

	sendViaWhatsApp(): void {
		if (!this.report) return;
		const phone = this.whatsappPhone(this.report.customer.mobile);
		if (!phone) {
			this.error = 'Customer does not have a valid mobile number for WhatsApp.';
			return;
		}
		this.error = '';
		const report = this.report;
		const supplier = this.auth.getSupplier();
		const senderName = supplier?.business_name || supplier?.full_name || '';
		const lines = [
			'*Milk Statement (45 Days)*',
			`Customer: *${report.customer.name}*`,
			`Period: ${report.period_start} to ${report.period_end}`,
			'',
			`Opening Balance: ₹${this.money(report.opening_balance_paise)}`,
			`Milk Taken: ${report.total_milk_liters.toFixed(3)} L`,
			`Milk Charges: ₹${this.money(report.total_milk_amount_paise)}`,
			`Paid in Period: ₹${this.money(report.total_paid_paise)}`,
			`*Remaining Balance: ₹${this.money(report.closing_balance_paise)}*`,
			'',
			senderName ? `Thank you!\n— ${senderName}` : 'Thank you!'
		];
		const url = `https://wa.me/${phone}?text=${encodeURIComponent(lines.join('\n'))}`;
		window.open(url, '_blank', 'noopener,noreferrer');
	}

	private whatsappPhone(rawMobile: string): string {
		let digits = (rawMobile || '').replace(/\D/g, '');
		if (digits.length === 11 && digits.startsWith('0')) {
			digits = digits.slice(1);
		}
		if (digits.length === 10) {
			return `91${digits}`;
		}
		return digits.length >= 11 ? digits : '';
	}

	private money(paise: number): string {
		return (paise / 100).toFixed(2);
	}
}
