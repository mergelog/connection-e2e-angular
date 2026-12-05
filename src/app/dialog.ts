import {
  afterNextRender,
  Component,
  ElementRef,
  inject,
  input,
  OnDestroy,
  output,
  viewChild,
} from '@angular/core';

@Component({
  selector: 'app-dialog',
  template: `
    <dialog
      #dialog
      class="modal"
      [attr.aria-labelledby]="labelId()"
      (cancel)="cancel($event)"
      (keydown)="trapFocus($event)"
    >
      <ng-content />
    </dialog>
  `,
})
export class Dialog implements OnDestroy {
  labelId = input.required<string>();
  busy = input(false);
  closed = output<void>();
  private dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private document = inject(ElementRef).nativeElement.ownerDocument as Document;
  private previousOverflow = this.document.body.style.overflow;
  private opener = this.document.activeElement as HTMLElement | null;

  constructor() {
    afterNextRender(() => {
      this.document.body.style.overflow = 'hidden';
      this.dialog().nativeElement.showModal();
    });
  }
  cancel(event: Event) {
    event.preventDefault();
    if (!this.busy()) this.closed.emit();
  }
  trapFocus(event: KeyboardEvent) {
    if (event.key !== 'Tab') return;
    const items = Array.from(
      this.dialog().nativeElement.querySelectorAll<HTMLElement>(
        'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]',
      ),
    ).filter((item) => item.getClientRects().length > 0);
    const first = items[0];
    const last = items[items.length - 1];
    if (!first) {
      event.preventDefault();
      return;
    }
    if (event.shiftKey && this.document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && this.document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
  ngOnDestroy() {
    this.dialog().nativeElement.close();
    this.document.body.style.overflow = this.previousOverflow;
    this.opener?.focus({ preventScroll: true });
  }
}
