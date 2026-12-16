import type { ClientViewState } from '../engine/types.js';

export function formatYen(amount: number): string {
  const abs = Math.abs(amount).toLocaleString('en-US');
  return amount < 0 ? `-¥${abs}` : `¥${abs}`;
}

export class RulesAndSummaryDialogs {
  private readonly rulesDialog = document.getElementById('rules-dialog') as HTMLDialogElement;
  private readonly summaryDialog = document.getElementById('summary-dialog') as HTMLDialogElement;
  private readonly summaryBody = document.getElementById('summary-body') as HTMLDivElement;
  private readonly summaryLobbyBtn = document.getElementById('summary-lobby-btn') as HTMLButtonElement;
  private readonly summaryRematchBtn = document.getElementById('summary-rematch-btn') as HTMLButtonElement;

  constructor(callbacks: { onRematch: () => void; onReturnToSetup: () => void }) {
    // Progressive light-dismiss fallback for browsers lacking native closedBy
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const outside = (e: PointerEvent, dialog: HTMLDialogElement) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      this.rulesDialog.addEventListener('pointerdown', (e) => {
        pressedOutside = outside(e, this.rulesDialog);
      });
      this.rulesDialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && outside(e, this.rulesDialog)) this.rulesDialog.close();
      });
    }

    this.rulesDialog.addEventListener('close', () => {
      this.rulesDialog.returnValue = '';
    });

    this.summaryDialog.addEventListener('close', () => {
      this.summaryDialog.returnValue = '';
    });

    this.summaryLobbyBtn.addEventListener('click', () => {
      this.summaryDialog.close();
      callbacks.onReturnToSetup();
    });

    this.summaryRematchBtn.addEventListener('click', () => {
      this.summaryDialog.close();
      callbacks.onRematch();
    });
  }

  public openRules(): void {
    if (!this.rulesDialog.open) {
      this.rulesDialog.showModal();
    }
  }

  public openSummary(state: ClientViewState): void {
    const { p1, p2 } = state.scores;
    const p1Name = state.config.playerNames.p1;
    const p2Name = state.config.playerNames.p2;

    let headline = 'MATCH TIED!';
    if (p1 > p2) headline = `${p1Name.toUpperCase()} WINS THE MATCH!`;
    else if (p2 > p1) headline = `${p2Name.toUpperCase()} WINS THE MATCH!`;

    const slaveUpsets = state.roundHistory.filter((r) => r.winnerRole === 'SLAVE').length;

    const rowsHtml = state.roundHistory
      .map((entry) => {
        const winnerName = entry.winner === 'p1' ? p1Name : p2Name;
        const badge = entry.winnerRole === 'SLAVE' ? 'SLAVE 5×' : 'EMPEROR 1×';
        return `
          <tr>
            <td>R${entry.round}</td>
            <td>Set ${entry.setNumber}</td>
            <td>${formatYen(entry.wagerYen)}</td>
            <td>${winnerName} (${badge})</td>
            <td>+${formatYen(entry.payoutYen)}</td>
          </tr>
        `;
      })
      .join('');

    this.summaryBody.innerHTML = `
      <div class="summary-winner-banner">
        <h2>${headline}</h2>
        <p>${slaveUpsets} Slave Rebellion${slaveUpsets === 1 ? '' : 's'} across 12 rounds</p>
      </div>
      <div class="summary-scores">
        <div class="summary-score-card ${p1 < 0 ? 'in-debt' : ''}">
          <span>${p1Name}</span>
          <strong>${formatYen(p1)}</strong>
        </div>
        <div class="summary-score-card ${p2 < 0 ? 'in-debt' : ''}">
          <span>${p2Name}</span>
          <strong>${formatYen(p2)}</strong>
        </div>
      </div>
      <div class="summary-table-wrap">
        <table>
          <caption>12-Round Match Ledger</caption>
          <thead>
            <tr>
              <th scope="col">Rd</th>
              <th scope="col">Set</th>
              <th scope="col">Stake</th>
              <th scope="col">Winner</th>
              <th scope="col">Payout</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;

    if (!this.summaryDialog.open) {
      this.summaryDialog.showModal();
    }
  }

  public closeSummary(): void {
    if (this.summaryDialog.open) {
      this.summaryDialog.close();
    }
  }
}
