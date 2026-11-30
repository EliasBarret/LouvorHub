import { Router } from '@angular/router';

function isInternalUrl(url: unknown): url is string {
  return typeof url === 'string' && url.startsWith('/') && !url.startsWith('//');
}

export function getPreviousNavigationUrl(router: Router): string | null {
  const url = router.getCurrentNavigation()?.previousNavigation?.finalUrl?.toString();
  return isInternalUrl(url) && url !== router.url ? url : null;
}

export function getNavigationReturnUrl(router: Router, fallback: string): string {
  const navigation = router.getCurrentNavigation();
  const returnUrl = navigation?.extras.state?.['returnUrl'];

  if (isInternalUrl(returnUrl) && returnUrl !== router.url) {
    return returnUrl;
  }

  return getPreviousNavigationUrl(router) ?? fallback;
}
