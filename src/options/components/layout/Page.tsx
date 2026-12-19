import { use, useId, useLayoutEffect, useRef, type FC, type ReactNode } from 'react';
import { NavigationContext } from '../../hooks/page';

export const Page: FC<{ title: string; children: ReactNode; ready?: boolean }> = ({
  title,
  children,
  ready = true,
}) => {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const afterLoadRef = useRef<(() => void) | null>(null);
  const titleId = useId();
  const navigation = use(NavigationContext);
  useLayoutEffect(() => {
    afterLoadRef.current = null;
    if (!navigation) return;
    const { target } = navigation.page;
    const control = target && document.getElementById(target);
    if (control) {
      const details = control.closest('details');
      if (details) details.open = true;
      control.focus({ preventScroll: true });
      control.scrollIntoView({ block: 'nearest' });
    } else if (!document.activeElement?.closest('.settings-search')) {
      // A lazy page can finish loading after the user has already started typing.
      headingRef.current?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }, [navigation]);

  useLayoutEffect(() => {
    if (ready) {
      afterLoadRef.current?.();
      afterLoadRef.current = null;
      return;
    }
    const target = navigation?.page.target;
    const control = target && document.getElementById(target);
    if (!control || control !== document.activeElement) return;

    // Rules loaded above the target can move it after the initial jump. Only
    // adjust that jump once, while the user still owns the same focus and scroll.
    const top = control.getBoundingClientRect().top;
    const scrollY = window.scrollY;
    const cancel = () => {
      afterLoadRef.current = null;
    };
    afterLoadRef.current = () => {
      if (
        document.activeElement === control &&
        window.scrollY === scrollY &&
        control.getBoundingClientRect().top !== top
      )
        control.scrollIntoView({ block: 'nearest' });
    };
    const events = new AbortController();
    const options = { passive: true, signal: events.signal };
    control.addEventListener('blur', cancel, options);
    window.addEventListener('wheel', cancel, options);
    window.addEventListener('touchmove', cancel, options);
    // The initial scrollIntoView may itself dispatch a deferred scroll event.
    window.addEventListener(
      'scroll',
      () => {
        if (window.scrollY !== scrollY) cancel();
      },
      options,
    );
    return () => events.abort();
  }, [navigation, ready]);

  return (
    <section className="settings-page" aria-labelledby={titleId}>
      <h1 id={titleId} ref={headingRef} tabIndex={-1}>
        {title}
      </h1>
      {children}
    </section>
  );
};
