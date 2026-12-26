/* ===================================================================== */
(() => {
  const ACCESS_KEY = '268e357d-eefd-4c78-b38a-5ff9389fa13f';

  const send = document.querySelector('#sendSanta');
  const box  = document.querySelector('#wish');
  if (!send || !box) return;

  send.addEventListener('click', () => {
    const text = box.value.trim();
    if (!text || ACCESS_KEY.startsWith('PASTE')) return;   
    fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({
        access_key: ACCESS_KEY,
        subject: 'A new wish for Santa',
        from_name: 'Letters to Santa',
        message: text
      })
    }).catch(() => {});                                      // the animation never breaks
  });
})();
