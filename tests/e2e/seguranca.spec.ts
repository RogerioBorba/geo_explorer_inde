import { test, expect } from '@playwright/test';

test('páginas de produção protegem scripts, enquadramento, MIME e referência', async ({ page }) => {
  const response = await page.goto('/');
  const headers = response!.headers();
  expect(headers['content-security-policy']).toContain("script-src 'self'");
  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(headers['content-security-policy']).not.toMatch(/script-src[^;]*'unsafe-inline'/);
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['x-frame-options']).toBe('DENY');
  expect(headers['referrer-policy']).toBe('no-referrer');
  expect(headers['permissions-policy']).toContain('geolocation=()');
});

test('metadados descartam protocolos ativos e credenciais, preservando recursos HTTPS', async ({ page }) => {
  const resources = ['javascript:alert(1)', 'data:text/html,teste', 'https://user:pass@dados.example/recurso', 'https://dados.example/recurso'];
  const xml = `<MD_Metadata><identificationInfo><MD_DataIdentification><title>Registro seguro</title></MD_DataIdentification></identificationInfo>${resources.map((url, i) => `<CI_OnlineResource><linkage><URL>${url}</URL></linkage><name>Recurso ${i}</name></CI_OnlineResource>`).join('')}</MD_Metadata>`;
  await page.route('https://dados.example/registro.xml', route => route.fulfill({ contentType: 'application/xml', body: xml }));
  await page.goto(`/metadado?link=${encodeURIComponent('https://dados.example/registro.xml')}`);
  await expect(page.getByRole('heading', { name: 'Registro seguro', exact: true })).toBeVisible();
  for (let i = 0; i < 3; i++) await expect(page.getByRole('link', { name: new RegExp(`^Recurso ${i}\\s`) })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /^Recurso 3\s/ })).toHaveAttribute('href', 'https://dados.example/recurso');
});
