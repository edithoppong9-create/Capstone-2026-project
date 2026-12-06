import {
  getCurrentUser,
  checkInTicket,
} from '../api.js';

import { clearSession } from '../session.js';

const form = document.querySelector('#checkin-form');
const eventIdInput = document.querySelector('#event-id');
const ticketTokenInput = document.querySelector('#ticket-token');
const message = document.querySelector('#checkin-message');
const submitButton = form.querySelector('button[type="submit"]');

function showMessage(text, isError = false) {
  message.textContent = text;
  message.className = isError ? 'error-message' : '';
}

async function checkStaffAccess() {
  const token = localStorage.getItem('ticketing_token');

  if (!token) {
    window.location.href = './login.html';
    return false;
  }

  try {
    const result = await getCurrentUser();

    if (result.user.role !== 'staff') {
      showMessage('Only staff accounts can access this page.', true);
      form.hidden = true;
      return false;
    }

    showMessage('Staff access verified. Ready to check in tickets.');
    return true;
  } catch (error) {
    if (error.code === 'UNAUTHENTICATED') {
      clearSession();
      window.location.href = './login.html';
      return false;
    }

    showMessage(error.message || 'Could not verify staff access.', true);
    return false;
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();

  const eventId = eventIdInput.value.trim();
  const token = ticketTokenInput.value.trim();

  if (!eventId || !token) {
    showMessage('Enter both the event ID and ticket code.', true);
    return;
  }

  submitButton.disabled = true;
  showMessage('Verifying ticket...');

  try {
    const result = await checkInTicket(token, eventId);

    showMessage(
      `Check-in successful! Booking: ${result.reference}. Time: ${new Date(result.checkedInAt).toLocaleString()}`
    );

    ticketTokenInput.value = '';
  } catch (error) {
    if (error.code === 'ALREADY_CHECKED_IN' && error.checkedInAt) {
      showMessage(
        `This ticket was already used at ${new Date(error.checkedInAt).toLocaleString()}.`,
        true
      );
    } else {
      showMessage(error.message || 'Ticket check-in failed.', true);
    }
  } finally {
    submitButton.disabled = false;
  }
});

checkStaffAccess();
