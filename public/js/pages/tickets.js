
import {
  getCurrentUser,
  listMyBookings,
  getRefundPreview,
  cancelBooking,
} from '../api.js';

import { clearSession } from '../session.js';

const ticketsMessage = document.querySelector('#tickets-message');
const ticketsList = document.querySelector('#tickets-list');

function showMessage(message, isError = false) {
  ticketsMessage.textContent = message;
  ticketsMessage.className = isError ? 'error-message' : '';
}

function formatPrice(amountCents) {
  return `GHS ${(amountCents / 100).toFixed(2)}`;
}

function createBookingCard(booking) {
  const card = document.createElement('article');
  card.className = 'event-card';

  const reference = document.createElement('h3');
  reference.textContent = `Booking: ${booking.reference}`;

  const status = document.createElement('p');
  status.textContent = `Status: ${booking.status}`;

  const quantity = document.createElement('p');
  quantity.textContent = `Tickets: ${booking.quantity}`;

  const total = document.createElement('p');
  const amount = Number(booking.totalCents);

  total.textContent = Number.isFinite(amount)
    ? `Total: ${formatPrice(amount)}`
    : 'Total: Not available';

  card.append(reference, status, quantity, total);
    if (booking.status === 'paid' && booking.ticketToken) {
    const ticketLabel = document.createElement('p');
    ticketLabel.textContent = 'Your signed ticket code:';

    const ticketCode = document.createElement('code');
    ticketCode.textContent = booking.ticketToken;

    const copyButton = document.createElement('button');
    copyButton.type = 'button';
    copyButton.className = 'button';
    copyButton.textContent = 'Copy ticket code';

    copyButton.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(booking.ticketToken);
        showMessage('Ticket code copied successfully.');
      } catch {
        showMessage('Could not copy the ticket code. Please select and copy it manually.', true);
      }
    });

    card.append(ticketLabel, ticketCode, copyButton);
  }

  if (booking.status === 'paid' || booking.status === 'pending') {
    const cancelButton = document.createElement('button');
    cancelButton.type = 'button';
    cancelButton.className = 'button';
    cancelButton.textContent = 'Cancel booking';

    cancelButton.addEventListener('click', async () => {
      cancelButton.disabled = true;
      showMessage('Calculating your refund...');

      try {
        const preview = await getRefundPreview(booking.reference);

        const refundAmount = Number(preview.refundAmountCents);

        const message = preview.status === 'pending'
          ? 'This booking is unpaid. Cancelling it will release the reserved tickets. No refund will be issued.'
          : `Your estimated refund is ${formatPrice(refundAmount)}. Do you want to cancel this booking?`;

        if (!window.confirm(message)) {
          cancelButton.disabled = false;
          showMessage('Cancellation was not completed.');
          return;
        }

        await cancelBooking(booking.reference);

        showMessage('Your booking has been cancelled successfully.');
        await loadTickets();
      } catch (error) {
        showMessage(error.message || 'Could not cancel this booking.', true);
        cancelButton.disabled = false;
      }
    });

    card.appendChild(cancelButton);
  }

  return card;
}

async function loadTickets() {
  const token = localStorage.getItem('ticketing_token');

  if (!token) {
    window.location.href = './login.html';
    return;
  }

  try {
    const result = await getCurrentUser();

    if (result.user.role !== 'attendee') {
      showMessage('This page is only available to attendee accounts.', true);
      return;
    }

    const data = await listMyBookings();
    const bookings = data.bookings || [];

    ticketsList.replaceChildren();

    if (bookings.length === 0) {
      showMessage('You have not booked any tickets yet.');
      return;
    }

    bookings.forEach((booking) => {
      ticketsList.append(createBookingCard(booking));
    });

    showMessage(`You have ${bookings.length} booking(s).`);
  } catch (error) {
    if (error.code === 'UNAUTHENTICATED') {
      clearSession();
      showMessage('Your session has expired. Please log in again.', true);
      return;
    }

    showMessage(error.message || 'Could not load your bookings.', true);
  }
}

loadTickets();
