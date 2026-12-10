export async function failureDetail(res: Response): Promise<string> {
  if (res.status === 401) return 'invalid or revoked API key';
  if (res.status === 429) return 'rate limited';
  return (await res.text()).trim().slice(0, 300);
}
