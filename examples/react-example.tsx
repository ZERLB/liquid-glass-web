import { useEffect, useRef } from 'react';
import { initTabBar, type TabBarController } from '../dist/liquid-glass.mjs';
import '../dist/liquid-glass.css';

interface TabItem {
  id: string;
  label: string;
  icon: React.ReactNode;
}

export function LiquidTabBar({
  tabs,
  activeIndex,
  onChange,
}: {
  tabs: TabItem[];
  activeIndex: number;
  onChange: (index: number) => void;
}) {
  const navRef = useRef<HTMLElement>(null);
  const controllerRef = useRef<TabBarController | null>(null);

  useEffect(() => {
    const controller = initTabBar(navRef.current, {
      initialIndex: activeIndex,
      onChange,
    });
    controllerRef.current = controller;
    return () => controller.destroy();
  }, []);

  useEffect(() => {
    controllerRef.current?.moveTo(activeIndex);
  }, [activeIndex]);

  return (
    <nav ref={navRef} className="lg-glass lg-tabbar" role="tablist" aria-label="Main navigation">
      <span className="lg-lens" aria-hidden="true">
        <span className="lg-lens-fill" />
        <span className="lg-lens-bubble" />
      </span>
      {tabs.map((tab) => (
        <button key={tab.id} type="button" role="tab" className="lg-tab" aria-label={tab.label}>
          {tab.icon}
        </button>
      ))}
    </nav>
  );
}
