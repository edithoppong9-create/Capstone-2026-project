
import {
  getCurrentUser,
  createEvent,
  addTicketTier,
  publishEvent,
} from '../api.js';

import { clearSession } from '../session.js';

const eventForm = document.querySelector('#event-form');
const tierForm = document.querySelector('#tier-form');
const publishForm = document.querySelector('#publish-form');

const eventMessage = document.querySelector('#event-message');
const tierMessage = document.querySelector('#tier-message');
const publishMessage = document.querySelector('#publish-message');

function showMessage(element, message, isError = false) {
  element.textContent = message;
  element.className = isError ? 'error-message' : 'success-message';
}

function setLoading(button, loading, originalText) {
  button.disabled = loading;
  button.textContent = loading ? 'Please wait...' : originalText;
}

async function checkOrganizer() {
  const token = localStorage.getItem('ticketing_token');

  if (!token) {
    window.location.href = './login.html';
    return false;
  }

  try {
    const result = await getCurrentUser();

    if (result.user.role !== 'organizer') {
      showMessage(
        eventMessage,
        'This dashboard is only available to organizer accounts.',
        true
      );
      eventForm.hidden = true;
      tierForm.hidden = true;
      publishForm.hidden = true;
      return false;
    }

    return true;
  } catch (error) {
    if (error.code === 'UNAUTHENTICATED') {
      clearSession();
      window.location.href = './login.html';
      return false;
    }

    showMessage(eventMessage, error.message, true);
    return false;
  }
}

eventForm.addEventListener('submit', async (event) => {
  event.preventDefault();

  const button = eventForm.querySelector('button[type="submit"]');
  setLoading(button, true, 'Create event');
  showMessage(eventMessage, '');

  const formData = new FormData(eventForm);

  try {
    const startsAt = new Date(formData.get('startsAt'));

    if (Number.isNaN(startsAt.getTime())) {
      throw new Error('Please enter a valid event date and time.');
    }

    const result = await createEvent({
      title: formData.get('title'),
      city: formData.get('city'),
      venue: formData.get('venue'),
      startsAt: startsAt.toISOString(),
    });

    const createdEvent = result.event || result;

    if (!createdEvent.id) {
      throw new Error('The event was created, but its ID was not returned.');
    }

    document.querySelector('#tier-event-id').value = createdEvent.id;
    document.querySelector('#publish-event-id').value = createdEvent.id;

    showMessage(
      eventMessage,
      `Event created successfully. Event ID: ${createdEvent.id}`
    );

    eventForm.reset();
  } catch (error) {
    showMessage(eventMessage, error.message, true);
  } finally {
    setLoading(button, false, 'Create event');
  }
});

tierForm.addEventListener('submit', async (event) => {
  event.preventDefault();

  const button = tierForm.querySelector('button[type="submit"]');
  setLoading(button, true, 'Add ticket type');
  showMessage(tierMessage, '');

  const formData = new FormData(tierForm);

  try {
    const price = Number(formData.get('price'));
    const capacity = Number(formData.get('capacity'));

    if (!Number.isFinite(price) || price < 0) {
      throw new Error('Please enter a valid ticket price.');
    }

    if (!Number.isSafeInteger(Math.round(price * 100))) {
      throw new Error('The ticket price is too large.');
    }

    if (!Number.isSafeInteger(capacity) || capacity < 1) {
      throw new Error('Available tickets must be a whole number greater than zero.');
    }

    await addTicketTier(formData.get('eventId'), {
      name: formData.get('name'),
      priceCents: Math.round(price * 100),
      capacity,
    });

    showMessage(tierMessage, 'Ticket type added successfully.');
    tierForm.reset();
  } catch (error) {
    showMessage(tierMessage, error.message, true);
  } finally {
    setLoading(button, false, 'Add ticket type');
  }
});

publishForm.addEventListener('submit', async (event) => {
  event.preventDefault();

  const button = publishForm.querySelector('button[type="submit"]');
  setLoading(button, true, 'Publish event');
  showMessage(publishMessage, '');

  const formData = new FormData(publishForm);

  try {
    await publishEvent(formData.get('eventId'));

    showMessage(
      publishMessage,
      'Your event has been published and is now available to attendees.'
    );

    publishForm.reset();
  } catch (error) {
    showMessage(publishMessage, error.message, true);
  } finally {
    setLoading(button, false, 'Publish event');
  }
});

checkOrganizer();
