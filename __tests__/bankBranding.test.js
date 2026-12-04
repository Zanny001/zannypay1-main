import {
  getBankIdentity,
  findBankLogo,
  isTrustedBankLogoUrl,
} from '../src/utils/bankBranding';

const accessLogo = 'https://cdn.jsdelivr.net/gh/Nigerian-Bank-Logos/ng-bank-logos@c843d5f6b3ca87d94d17807baf1b92e9398a61a5/logos/ngn/png/commercial-banks/Access%20Bank%20Nigeria.png';
const sourceAccessLogo = 'https://cdn.jsdelivr.net/gh/Nigerian-Bank-Logos/ng-bank-logos@main/logos/ngn/png/commercial-banks/Access%20Bank%20Nigeria.png';

describe('Nigerian bank logo resolution', () => {
  const index = {
    banks: [
      {
        name: 'Access Bank Nigeria',
        aliases: ['Access Bank'],
        bankCode: '000014',
        scCode: '044',
        logos: { png: sourceAccessLogo },
      },
      {
        name: 'Unknown MFB',
        aliases: [],
        bankCode: '090000',
        logos: { png: 'https://cdn.jsdelivr.net/gh/Nigerian-Bank-Logos/ng-bank-logos@c843d5f6b3ca87d94d17807baf1b92e9398a61a5/logos/_default.png' },
      },
    ],
  };

  it('resolves bank marks by provider bank code or exact alias', () => {
    expect(findBankLogo(index, 'Other label', '000014')).toBe(accessLogo);
    expect(findBankLogo(index, 'Access Bank')).toBe(accessLogo);
    expect(findBankLogo(index, '', '044')).toBe(accessLogo);
  });

  it('does not return the shared placeholder for institutions without a real logo', () => {
    expect(findBankLogo(index, 'Unknown MFB', '090000')).toBeNull();
  });

  it('falls back to a real bank-name match when the code match has only a placeholder', () => {
    const fallbackIndex = {
      banks: [
        { name: 'Access Bank Legacy', bankCode: '000014', logos: { png: 'https://cdn.jsdelivr.net/gh/Nigerian-Bank-Logos/ng-bank-logos@main/logos/_default.png' } },
        { name: 'Access Bank Nigeria', aliases: ['Access Bank'], bankCode: '000015', logos: { png: sourceAccessLogo } },
      ],
    };
    expect(findBankLogo(fallbackIndex, 'Access Bank', '000014')).toBe(accessLogo);
  });


  it('reads bank name, code and logo from supported transaction metadata shapes', () => {
    expect(getBankIdentity({
      bank: { name: 'Access Bank', code: '044' },
      metadata: { recipient: { bankCode: '000014' }, bankLogoUrl: 'https://untrusted.example/logo.png' },
    })).toEqual({
      name: 'Access Bank',
      code: '044',
      logoUrl: 'https://untrusted.example/logo.png',
    });
    expect(getBankIdentity({
      metadata: { transfer: { bankName: 'GTBank', bankCode: '058' } },
    })).toEqual({ name: 'GTBank', code: '058', logoUrl: null });
    expect(getBankIdentity({
      metadata: { recipient: { bank: { name: 'Zenith Bank', code: '057', logoUrl: 'https://untrusted.example/zenith.png' } } },
    })).toEqual({ name: 'Zenith Bank', code: '057', logoUrl: 'https://untrusted.example/zenith.png' });
    expect(getBankIdentity({ bank: 'GTBank' })).toEqual({ name: 'GTBank', code: null, logoUrl: null });
  });

  it('rejects arbitrary remote URLs and non-CDN paths', () => {
    expect(isTrustedBankLogoUrl(accessLogo)).toBe(true);
    expect(isTrustedBankLogoUrl('https://evil.example/logo.png')).toBe(false);
    expect(isTrustedBankLogoUrl('https://cdn.jsdelivr.net/gh/Nigerian-Bank-Logos/ng-bank-logos@c843d5f6b3ca87d94d17807baf1b92e9398a61a5/logos/_default.png')).toBe(false);
    expect(isTrustedBankLogoUrl('javascript:alert(1)')).toBe(false);
  });
});
