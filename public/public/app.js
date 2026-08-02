document.addEventListener('DOMContentLoaded', () => {
    const authView = document.getElementById('auth-view');
    const dashboardView = document.getElementById('dashboard-view');
    const twofaVerifyView = document.getElementById('twofa-verify-view');
    
    const authForm = document.getElementById('auth-form');
    const authTitle = document.getElementById('auth-title');
    const authSubtitle = document.getElementById('auth-subtitle');
    const submitBtn = document.getElementById('submit-btn');
    const toggleLink = document.getElementById('toggle-link');
    const togglePrompt = document.getElementById('toggle-prompt');
    
    const usernameInput = document.getElementById('username');
    const passwordInput = document.getElementById('password');
    
    const alertBox = document.getElementById('alert-box');
    const userDisplay = document.getElementById('user-display');
    const logoutBtn = document.getElementById('logout-btn');
    const setup2faBtn = document.getElementById('setup-2fa-btn');
    
    const twofaSetupContainer = document.getElementById('twofa-setup-container');
    const qrCodeImg = document.getElementById('qr-code-img');
    const secretText = document.getElementById('secret-text');
    const twofaEnableForm = document.getElementById('twofa-enable-form');
    const enableTwofaToken = document.getElementById('enable-twofa-token');
    
    const twofaVerifyForm = document.getElementById('twofa-verify-form');
    const twofaToken = document.getElementById('twofa-token');

    let isLoginMode = true;

    // Check session on load
    checkSession();

    function showAlert(message, isError = true) {
        alertBox.textContent = message;
        alertBox.className = isError ? 'alert-error' : 'alert-success';
        alertBox.classList.remove('hidden');
        setTimeout(() => alertBox.classList.add('hidden'), 5000);
    }

    function showView(view) {
        authView.classList.add('hidden');
        dashboardView.classList.add('hidden');
        twofaVerifyView.classList.add('hidden');
        view.classList.remove('hidden');
    }

    toggleLink.addEventListener('click', (e) => {
        e.preventDefault();
        isLoginMode = !isLoginMode;
        if (isLoginMode) {
            authTitle.textContent = 'Welcome Back';
            authSubtitle.textContent = 'Log in to your account';
            submitBtn.textContent = 'Log In';
            togglePrompt.textContent = "Don't have an account?";
            toggleLink.textContent = 'Register here';
        } else {
            authTitle.textContent = 'Create Account';
            authSubtitle.textContent = 'Sign up for secure access';
            submitBtn.textContent = 'Register';
            togglePrompt.textContent = 'Already have an account?';
            toggleLink.textContent = 'Log in here';
        }
        authForm.reset();
        alertBox.classList.add('hidden');
    });

    authForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const username = usernameInput.value;
        const password = passwordInput.value;
        const endpoint = isLoginMode ? '/api/login' : '/api/register';

        try {
            const res = await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password })
            });
            const data = await res.json();

            if (!res.ok) throw new Error(data.error);

            if (isLoginMode) {
                if (data.requires2FA) {
                    showView(twofaVerifyView);
                } else {
                    checkSession();
                }
            } else {
                showAlert('Registration successful! You can now log in.', false);
                toggleLink.click(); // Switch to login view
            }
        } catch (err) {
            showAlert(err.message);
        }
    });

    twofaVerifyForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
            const res = await fetch('/api/2fa/verify-login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token: twofaToken.value })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            twofaToken.value = '';
            checkSession();
        } catch (err) {
            showAlert(err.message);
        }
    });

    logoutBtn.addEventListener('click', async () => {
        await fetch('/api/logout', { method: 'POST' });
        checkSession();
    });

    setup2faBtn.addEventListener('click', async () => {
        try {
            const res = await fetch('/api/2fa/setup', { method: 'POST' });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);

            qrCodeImg.src = data.qrCode;
            secretText.textContent = data.secret;
            twofaSetupContainer.classList.remove('hidden');
            setup2faBtn.classList.add('hidden');
        } catch (err) {
            showAlert(err.message);
        }
    });

    twofaEnableForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
            const res = await fetch('/api/2fa/enable', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token: enableTwofaToken.value })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);

            showAlert('2FA Enabled successfully!', false);
            twofaSetupContainer.classList.add('hidden');
        } catch (err) {
            showAlert(err.message);
        }
    });

    async function checkSession() {
        try {
            const res = await fetch('/api/session');
            const data = await res.json();
            
            if (data.loggedIn) {
                userDisplay.textContent = data.username;
                showView(dashboardView);
                twofaSetupContainer.classList.add('hidden');
                setup2faBtn.classList.remove('hidden');
            } else {
                showView(authView);
            }
        } catch (err) {
            console.error('Session check failed', err);
        }
    }
});
