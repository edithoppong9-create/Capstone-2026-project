
import { login, signup } from '../api.js';
import { saveSession } from '../session.js';

const loginForm = document.querySelector('#login-form');
const signupForm = document.querySelector('#signup-form');

const loginMessage = document.querySelector('#login-message');
const signupMessage = document.querySelector('#signup-message');

function showMessage(element, message, isError = false) {
  element.textContent = message;
  element.className = isError ? 'error-message' : 'success-message';
}

function redirectUser(user) {
  if (user.role === 'organizer') {
    window.location.href = './organizer.html';
    return;
  }

  if (user.role === 'staff') {
    window.location.href = './index.html';
    return;
  }

  window.location.href = './tickets.html';
}

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();

  const button = loginForm.querySelector('button[type="submit"]');
  button.disabled = true;
  button.textContent = 'Logging in...';
  showMessage(loginMessage, '');

  const formData = new FormData(loginForm);

  try {
    const result = await login({
      email: formData.get('email'),
      password: formData.get('password'),
    });

    saveSession(result);
    showMessage(loginMessage, 'Login successful. Redirecting...');

    redirectUser(result.user);
  } catch (error) {
    showMessage(loginMessage, error.message, true);
    button.disabled = false;
    button.textContent = 'Log in';
  }
});

signupForm.addEventListener('submit', async (event) => {
  event.preventDefault();

  const button = signupForm.querySelector('button[type="submit"]');
  button.disabled = true;
  button.textContent = 'Creating account...';
  showMessage(signupMessage, '');

  const formData = new FormData(signupForm);

  try {
    const result = await signup({
      name: formData.get('name'),
      email: formData.get('email'),
      password: formData.get('password'),
      role: formData.get('role'),
    });

    saveSession(result);
    showMessage(signupMessage, 'Account created successfully. Redirecting...');

    redirectUser(result.user);
  } catch (error) {
    showMessage(signupMessage, error.message, true);
    button.disabled = false;
    button.textContent = 'Create account';
  }
});