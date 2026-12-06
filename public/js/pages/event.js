import {
  getEvent,
  createBooking,
  pay,
  joinWaitlist,
  getMyWaitlist,
  acceptWaitlistOffer,
} from '../api.js';

import { getUser } from '../session.js';
import { el } from '../ui.js';

const eventDetails = document.getElementById('event-details');
const bookingSection = document.getElementById('booking-section');
const ticketTiers = document.getElementById('ticket-tiers');
const bookingForm = document.getElementById('booking-form');
const quantityInput = document.getElementById('quantity');
const bookingTotal = document.getElementById('booking-total');
const bookButton = document.getElementById('book-button');
const bookingMessage = document.getElementById('booking-message');

const checkoutSection = document.getElementById('checkout-section');
const bookingSummary = document.getElementById('booking-summary');
const countdownDisplay = document.getElementById('countdown');
const paymentForm = document.getElementById('payment-form');
const paymentMessage = document.getElementById('payment-message');
const eventError = document.getElementById('event-error');

let currentEvent = null;
let currentBooking = null;
let countdownInterval = null;
let timeRemaining = 300;

function formatPrice(priceCents) {
  return new Intl.NumberFormat('en-GH', {
    style: 'currency',
    currency: 'GHS',
  }).format(priceCents / 100);
}

function formatDate(dateValue) {
  return new Date(dateValue).toLocaleString('en-GH', {
    dateStyle: 'long',
    timeStyle: 'short',
  });
}

function getSelectedTier() {
  const selected = document.querySelector(
    'input[name="tierId"]:checked'
  );

  if (!selected) return null;

  return currentEvent.tiers.find(
    (tier) => tier.id === selected.value
  );
}

function updateBookingTotal() {
  const tier = getSelectedTier();
  const quantity = Number(quantityInput.value);

  if (!tier || !Number.isInteger(quantity) || quantity < 1) {
    bookingTotal.textContent = 'Select a ticket and quantity.';
    return;
  }

  if (quantity > tier.seatsLeft || quantity > 10) {
    bookingTotal.textContent =
      'The selected quantity is not available.';
    return;
  }

  bookingTotal.textContent =
    `Total: ${formatPrice(tier.priceCents * quantity)}`;
}

async function handleJoinWaitlist(tier, button, message) {
  const user = getUser();

  if (!user) {
    message.textContent =
      'Please log in as an attendee to join the waitlist.';

    return;
  }

  if (user.role !== 'attendee') {
    message.textContent =
      'Only attendee accounts can join the waitlist.';

    return;
  }

  const quantity = Number(quantityInput.value);

  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
    message.textContent = 'Choose between 1 and 10 tickets.';
    return;
  }

  button.disabled = true;
  message.textContent = 'Joining waitlist...';

  try {
    await joinWaitlist(tier.id, quantity);

    message.className = 'success-message';
    message.textContent =
      'You have successfully joined the waitlist. We will notify you when a ticket is offered.';
    button.textContent = 'Joined waitlist';
  } catch (error) {
    message.className = 'error-message';
    message.textContent = error.message;
    button.disabled = false;
  }
}
async function displayWaitlistOffer(tier, tierCard) {
  const user = getUser();

  if (!user || user.role !== 'attendee') return;

  try {
    const result = await getMyWaitlist(tier.id);
    const entries = result.entries || [];

    const offeredEntry = entries.find(
      (entry) => entry.status === 'offered'
    );

    if (!offeredEntry) return;

    const offerMessage = el('p', {
      className: 'success-message',
      role: 'status',
    }, 'A ticket has been offered to you!');

    const countdown = el('p', {
      className: 'waitlist-countdown',
    });

    const acceptButton = el('button', {
      type: 'button',
      className: 'button',
    }, 'Accept ticket offer');

    let interval;

    function updateOfferCountdown() {
      const remaining = new Date(
        offeredEntry.offerExpiresAt
      ).getTime() - Date.now();

      if (remaining <= 0) {
        clearInterval(interval);
        countdown.textContent = 'This offer has expired.';
        acceptButton.disabled = true;
        return;
      }

      const minutes = Math.floor(remaining / 60000);
      const seconds = Math.floor((remaining % 60000) / 1000);

      countdown.textContent =
        `Time remaining: ${minutes}:${String(seconds).padStart(2, '0')}`;
    }

    acceptButton.addEventListener('click', async () => {
      acceptButton.disabled = true;
      offerMessage.textContent = 'Accepting your ticket offer...';

      try {
        const booking = await acceptWaitlistOffer(offeredEntry.id);

        clearInterval(interval);

        offerMessage.textContent =
          `Offer accepted! Your booking reference is ${booking.reference}.`;

        countdown.textContent =
          'Your ticket is reserved. Complete payment in My Tickets or the booking page.';
      } catch (error) {
        offerMessage.textContent = error.message;
        acceptButton.disabled = false;
      }
    });

    tierCard.append(
      offerMessage,
      countdown,
      acceptButton
    );

    updateOfferCountdown();
    interval = setInterval(updateOfferCountdown, 1000);
  } catch (error) {
    console.error('Could not check waitlist offer:', error);
  }
}

function displayEvent(event) {
  eventDetails.replaceChildren();

  const availableTickets = event.tiers.reduce(
    (total, tier) => total + tier.seatsLeft,
    0
  );

  const detailsCard = el('div', {
    className: 'event-details-card',
  }, [
    el('p', { className: 'eyebrow' }, event.city),
    el('h1', {}, event.title),
    el('p', {}, `Venue: ${event.venue}`),
    el('p', {}, `Date: ${formatDate(event.startsAt)}`),
    el('p', {}, `${availableTickets} tickets available`),
  ]);

  eventDetails.appendChild(detailsCard);

  displayTicketTiers(event);

  const user = getUser();

  if (!user) {
    bookingMessage.replaceChildren(
      el('p', {}, 'Please log in as an attendee to book tickets.'),
      el('a', {
        className: 'button',
        href: './login.html',
      }, 'Log in')
    );

    bookButton.disabled = true;
  } else if (user.role !== 'attendee') {
    bookingMessage.textContent =
      'Only attendee accounts can book tickets.';
    bookButton.disabled = true;
  }

  bookingSection.hidden = false;
}

function displayTicketTiers(event) {
  ticketTiers.replaceChildren();

  event.tiers.forEach((tier) => {
    const soldOut = tier.seatsLeft <= 0;

    const radio = el('input', {
      type: 'radio',
      name: 'tierId',
      value: tier.id,
      disabled: soldOut,
      onChange: updateBookingTotal,
    });

    const tierMessage = el('p', {
      className: 'waitlist-message',
      role: 'status',
    });

    const tierCard = el('div', {
      className: soldOut
        ? 'ticket-tier sold-out-tier'
        : 'ticket-tier',
    }, [
      el('h3', {}, tier.name),

      el('p', {
        className: 'price-text',
      }, formatPrice(tier.priceCents)),

      el('p', {}, soldOut
        ? 'Sold out'
        : `${tier.seatsLeft} tickets remaining`),

      el('label', {}, [
        radio,
        soldOut ? 'Sold out' : 'Select this ticket',
      ]),

      ...(soldOut ? [
        el('button', {
          type: 'button',
          className: 'button',
          onClick: (event) => {
            handleJoinWaitlist(tier, event.currentTarget, tierMessage);
          },
        }, 'Join waitlist'),
      ] : []),

      ...(soldOut ? [tierMessage] : []),
    ]);
    ticketTiers.appendChild(tierCard);
    displayWaitlistOffer(tier, tierCard);
  });

  const firstAvailable = event.tiers.find(
    (tier) => tier.seatsLeft > 0
  );

  if (firstAvailable) {
    const firstRadio = document.querySelector(
      `input[name="tierId"][value="${firstAvailable.id}"]`
    );

    firstRadio.checked = true;
  } else {
    bookingMessage.textContent =
      'All tickets for this event are sold out. You can join a waitlist for a sold-out ticket tier.';
    bookButton.disabled = true;
  }

  updateBookingTotal();
}

function startCountdown() {
  clearInterval(countdownInterval);

  timeRemaining = 300;
  updateCountdownDisplay();

  countdownInterval = setInterval(() => {
    timeRemaining -= 1;
    updateCountdownDisplay();

    if (timeRemaining <= 0) {
      clearInterval(countdownInterval);

      countdownDisplay.textContent = 'Expired';
      paymentMessage.textContent =
        'Your checkout time has expired. Please start a new booking.';

      paymentForm.querySelector(
        'button[type="submit"]'
      ).disabled = true;
    }
  }, 1000);
}

function updateCountdownDisplay() {
  const minutes = Math.floor(timeRemaining / 60);
  const seconds = timeRemaining % 60;

  countdownDisplay.textContent =
    `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

bookingForm.addEventListener('submit', async (event) => {
  event.preventDefault();

  bookingMessage.textContent = '';
  bookButton.disabled = true;

  try {
    const user = getUser();

    if (!user) {
      throw new Error('Please log in before booking tickets.');
    }

    if (user.role !== 'attendee') {
      throw new Error('Only attendee accounts can book tickets.');
    }

    const tier = getSelectedTier();
    const quantity = Number(quantityInput.value);

    if (!tier) {
      throw new Error('Please select an available ticket.');
    }

    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
      throw new Error('Choose between 1 and 10 tickets.');
    }

    if (quantity > tier.seatsLeft) {
      throw new Error('Not enough tickets are available.');
    }

    currentBooking = await createBooking({
      eventId: currentEvent.id,
      tierId: tier.id,
      quantity,
    });

    bookingSummary.textContent =
      `${currentBooking.quantity} ${currentBooking.tierName} ticket(s) for ${currentBooking.eventTitle}. Total: ${formatPrice(currentBooking.totalCents)}. Booking reference: ${currentBooking.reference}`;

    bookingSection.hidden = true;
    checkoutSection.hidden = false;

    startCountdown();
  } catch (error) {
    bookingMessage.textContent = error.message;
    bookButton.disabled = false;
  }
});

quantityInput.addEventListener('input', updateBookingTotal);

paymentForm.addEventListener('submit', async (event) => {
  event.preventDefault();

  paymentMessage.textContent = '';

  const paymentButton = paymentForm.querySelector(
    'button[type="submit"]'
  );

  if (timeRemaining <= 0) {
    paymentMessage.textContent =
      'Your checkout time has expired. Please start a new booking.';
    return;
  }

  paymentButton.disabled = true;

  try {
    const cardNumber = document.getElementById('card-number').value;

    let paymentToken;

    if (cardNumber === '4242424242424242') {
      paymentToken = 'tok_success';
    } else if (cardNumber === '4000000000000002') {
      paymentToken = 'tok_declined';
    } else {
      throw new Error(
        'Use the successful or declined test card number provided.'
      );
    }

    const result = await pay(
      currentBooking.reference,
      paymentToken
    );

    clearInterval(countdownInterval);

    paymentMessage.className = 'success-message';
    paymentMessage.textContent =
      `Payment successful! Your booking reference is ${result.reference}.`;

    paymentButton.textContent = 'Payment completed';
  } catch (error) {
    paymentMessage.className = 'error-message';
    paymentMessage.textContent = error.message;
    paymentButton.disabled = false;
  }
});

async function initializeEventPage() {
  const params = new URLSearchParams(window.location.search);
  const eventId = params.get('id');

  if (!eventId) {
    eventError.textContent = 'No event was selected.';
    return;
  }

  eventError.textContent = 'Loading event...';

  try {
    currentEvent = await getEvent(eventId);
    eventError.textContent = '';
    displayEvent(currentEvent);
  } catch (error) {
    eventError.textContent = error.message;
  }
}

initializeEventPage();
