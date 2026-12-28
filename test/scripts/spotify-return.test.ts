import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const html = readFileSync('site/spotify/index.html', 'utf8');
const between = (a: string, b: string) => html.slice(html.indexOf(a) + a.length, html.indexOf(b));
// The page is one plain file, so its rules are read out of it rather than imported.
const target = new Function(`${between('/* rules:start */', '/* rules:end */')}; return target;`)() as (search: string) => string | null;
const search = (address: string, extra = 'code=abc') => `?${extra}&state=random.${Buffer.from(address).toString('base64url')}`;

describe('Spotify return page', () => {
  it.each([
    'http://127.0.0.1:8888',
    'http://localhost:8888',
    'http://10.1.2.3:8888',
    'http://172.16.0.4',
    'http://172.31.255.4:9000',
    'http://192.168.1.60:8888',
    'http://169.254.10.10:8888',
    'http://100.101.102.103:8888',
    'https://192.168.1.60',
    'http://[::1]:8888',
    'http://[fd12:3456::1]:8888',
    'http://[fe80::1]:8888',
    'http://media-pc:8888',
    'http://worship.local:8888',
    'http://playlists.lan',
    'http://app.church.internal:8888',
    'http://nas.home.arpa:8888',
  ])('goes back to %s', (address) => {
    const to = new URL(target(search(address))!);
    expect(to.origin).toBe(address);
    expect(to.pathname).toBe('/callback');
    expect(to.searchParams.get('code')).toBe('abc');
    expect(to.searchParams.get('state')).toBe(new URLSearchParams(search(address)).get('state'));
  });

  it.each([
    'http://evil.com',
    'https://evil.com',
    'http://8.8.8.8',
    'http://172.15.0.1',
    'http://172.32.0.1',
    'http://192.169.1.1',
    'http://100.128.0.1',
    'http://192.168.1.5.evil.com',
    'http://localhost.evil.com',
    'http://evil.com.',
    'http://local.evil.com',
    'http://evillocal.com',
    'http://ai',
    'http://xn--p1ai',
    'http://192.168.1.5@evil.com',
    'http://evil.com#.local',
    'http://evil.com/.local',
    'http://evil.com?.local',
    'http://evil.com\\.local',
    'http://3232235777', // 192.168.1.1 as one number: harmless, but not how a browser writes it
    'http://0x08080808',
    'http://0300.0250.1.1',
    'http://[2001:4860:4860::8888]',
    'http://[::ffff:8.8.8.8]',
    'http://192.168.1.5:8888/',
    'http://192.168.1.5:8888/steal',
    'HTTP://192.168.1.5',
    'javascript:alert(1)',
    'data:text/html,x',
    'file:///etc/passwd',
    '//evil.com',
    ' http://192.168.1.5',
    '',
  ])('never goes to %s', (address) => {
    expect(target(search(address))).toBeNull();
  });

  it('copes with a missing or garbled state', () => {
    for (const s of ['', '?code=a', '?code=a&state=', '?code=a&state=plain', '?code=a&state=x.%%%', '?code=a&state=x.____']) expect(target(s)).toBeNull();
  });

  it('passes on a declined sign-in, and nothing Spotify did not send', () => {
    const to = new URL(target(search('http://10.0.0.2:8888', 'error=access_denied&next=http://evil.com'))!);
    expect([...to.searchParams.keys()]).toEqual(['error', 'state']);
  });

  it('allows only its own script and style, and loads nothing', () => {
    const hash = (tag: string) => `'sha256-${createHash('sha256').update(between(`<${tag}>`, `</${tag}>`)).digest('base64')}'`;
    expect(html).toContain(`script-src ${hash('script')}; style-src ${hash('style')};`);
    expect(html).toContain("default-src 'none'");
    expect(html).not.toMatch(/<(img|link|iframe|form)\b|<script [^>]*src|\bfetch\(|innerHTML/);
  });
});
