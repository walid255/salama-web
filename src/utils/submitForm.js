// Posts a form to a Pages Function. Resolves only when the server confirms that
// the email was accepted for delivery; throws an Error with a visitor-ready message otherwise.
export async function submitForm(path, data) {
  let response;
  try {
    response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
  } catch {
    throw new Error('We could not reach our server. Please check your internet connection and try again.');
  }

  // A missing function can answer with an HTML page, so a 200 alone is not proof of delivery.
  const result = await response.json().catch(() => null);
  if (!response.ok || result?.ok !== true) {
    throw new Error(result?.error || 'Nothing was sent because of a problem on our side.');
  }
  return result;
}
