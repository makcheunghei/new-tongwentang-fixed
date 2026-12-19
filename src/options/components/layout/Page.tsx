import { use, useId, useLayoutEffect, useRef, type FC, type ReactNode } from 'react';
import { NavigationContext } from '../../hooks/page';

export const Page: FC<{ title: string; children: ReactNode }> = ({ title, children }) => {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const navigation = use(NavigationContext);
  useLayoutEffect(() => {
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
  return (
    <section className="settings-page" aria-labelledby={titleId}>
      <h1 id={titleId} ref={headingRef} tabIndex={-1}>
        {title}
      </h1>
      {children}
    </section>
  );
};
