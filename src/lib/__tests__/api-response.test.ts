import { readApiJson } from '../api-response';

describe('readApiJson', () => {
  it('reports an HTTP error when a route returns HTML instead of JSON', async () => {
    const response = {
      headers: { get: () => 'text/html; charset=utf-8' },
      ok: false,
      status: 404,
      json: jest.fn(),
    };

    await expect(readApiJson(response, 'Impossible de charger les pays.'))
      .rejects.toThrow('Impossible de charger les pays. (HTTP 404, réponse serveur non JSON).');
    expect(response.json).not.toHaveBeenCalled();
  });

  it('uses the API error message from a JSON response', async () => {
    const response = {
      headers: { get: () => 'application/json' },
      ok: false,
      status: 404,
      json: jest.fn().mockResolvedValue({ success: false, error: 'Pays non pris en charge.' }),
    };

    await expect(readApiJson(response, 'Moyens de paiement indisponibles.'))
      .rejects.toThrow('Pays non pris en charge.');
  });
});
