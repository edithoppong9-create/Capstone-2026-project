
import { getCurrentUser, listMyBookings } from '../api.js';
import { clearSession } from '../session.js';

const ticketsMessage = document.querySelector('#tickets-message');
const ticketsList = document.querySelector('#tickets-list');

function showMessage(message, isError = false) {
  ticketsMessage.textContent = message;
  ticketsMessage.className = isError ? 'error-message' : '';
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
    ? `Total: GHS ${(amount / 100).toFixed(2)}`
    : 'Total: Not available';

  card.append(reference, status, quantity, total);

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
