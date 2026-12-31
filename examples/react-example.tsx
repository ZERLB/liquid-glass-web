import { useEffect, useRef, type ReactNode } from 'react';
import { initTabBar, type TabBarController } from '@zerlb/liquid-glass-web';
import '@zerlb/liquid-glass-web/css';

interface Tab {
  id: string;
  label: string;
  icon: ReactNode;
}

interface Props {
  tabs: Tab[];
  activeIndex: number;
  onChange: (index: number) => void;
}

/** Each tab opens the element with id={`panel-${tab.id}`} and role="tabpanel". */
export function LiquidTabBar({ tabs, activeIndex, onChange }: Props) {
  const barRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<TabBarController | null>(null);
  const onChangeRef = useRef(onChange);

  // The bar starts once, so it reads the latest callback from here.
  useEffect(() => {
    onChangeRef.current = onChange;
  });

  useEffect(() => {
    const controller = initTabBar(barRef.current, (index) => onChangeRef.current(index));
    controllerRef.current = controller;
    return () => controller.destroy();
  }, []);

  // Follow changes that come from outside the bar.
  useEffect(() => {
    controllerRef.current?.moveTo(activeIndex);
  }, [activeIndex]);

  return (
    <div ref={barRef} className="lg-glass lg-tabbar" role="tablist" aria-label="Sections">
      <span className="lg-lens" aria-hidden="true">
        <span className="lg-lens-fill" />
        <span className="lg-lens-bubble" />
      </span>
      {tabs.map((tab, index) => (
        <button
          key={tab.id}
          id={`tab-${tab.id}`}
          type="button"
          role="tab"
          className="lg-tab"
          aria-selected={index === activeIndex}
        >
          {tab.icon}
          <span>{tab.label}</span>
        </button>
      ))}
    </div>
  );
}
