window.useAccessibilityScan = function useAccessibilityScan(speak) {
  const { useCallback, useEffect, useRef, useState } = React;
  const [activeIndex, setActiveIndex] = useState(-1);
  const [scanning, setScanning] = useState(false);
  const itemsRef = useRef([]);
  const indexRef = useRef(-1);
  const tokenRef = useRef(0);

  const stop = useCallback(() => {
    tokenRef.current += 1;
    itemsRef.current = [];
    indexRef.current = -1;
    setActiveIndex(-1);
    setScanning(false);
    document.querySelectorAll('.scan-focus').forEach((item) => item.classList.remove('scan-focus'));
  }, []);

  const select = useCallback(() => {
    const item = itemsRef.current[indexRef.current];
    if (!item) return false;
    stop();
    item.element.click();
    return true;
  }, [stop]);

  const start = useCallback(async (container, intro) => {
    stop();
    if (!container) return;
    const elements = Array.from(container.querySelectorAll('button:not(:disabled), input:not(:disabled), textarea:not(:disabled), a[href]'))
      .filter((element) => element.offsetParent !== null && !element.hasAttribute('data-scan-ignore'));
    if (!elements.length) return;
    itemsRef.current = elements.map((element) => ({
      element,
      label: element.getAttribute('aria-label') || element.innerText || element.placeholder || element.value || '버튼',
    }));
    const token = tokenRef.current;
    setScanning(true);
    await speak(`${intro || '화면 안내입니다.'} 항목을 하나씩 읽겠습니다. 왼쪽으로 밀면 선택하고, 오른쪽으로 밀면 다시 읽습니다.`);
    if (token !== tokenRef.current) return;
    let index = 0;
    const readNext = async () => {
      if (token !== tokenRef.current) return;
      if (index >= itemsRef.current.length) {
        stop();
        await speak('화면 읽기가 끝났습니다. 다시 들으려면 화면 읽기 버튼을 누르세요.');
        return;
      }
      const current = index;
      indexRef.current = current;
      setActiveIndex(current);
      itemsRef.current.forEach((item, itemIndex) => item.element.classList.toggle('scan-focus', itemIndex === current));
      await speak(itemsRef.current[current].label.trim());
      if (token !== tokenRef.current) return;
      index += 1;
      window.setTimeout(readNext, 1200);
    };
    readNext();
  }, [speak, stop]);

  const restart = useCallback(() => {
    if (!itemsRef.current.length) return;
    indexRef.current = -1;
    setActiveIndex(-1);
    const first = itemsRef.current[0];
    indexRef.current = 0;
    setActiveIndex(0);
    itemsRef.current.forEach((item, itemIndex) => item.element.classList.toggle('scan-focus', itemIndex === 0));
    speak(first.label.trim());
  }, [speak]);

  useEffect(() => {
    let touchStart = null;
    const onTouchStart = (event) => {
      if (event.touches.length !== 1) { touchStart = null; return; }
      touchStart = { x: event.touches[0].clientX, y: event.touches[0].clientY };
    };
    const onTouchEnd = (event) => {
      if (!touchStart || !itemsRef.current.length) return;
      const dx = event.changedTouches[0].clientX - touchStart.x;
      const dy = event.changedTouches[0].clientY - touchStart.y;
      touchStart = null;
      if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      if (dx < 0) select();
      else restart();
    };
    const onKeyDown = (event) => {
      if (!itemsRef.current.length || ['INPUT', 'TEXTAREA'].includes(event.target?.tagName)) return;
      if (event.key === 'ArrowLeft') { event.preventDefault(); select(); }
      if (event.key === 'ArrowRight') { event.preventDefault(); restart(); }
    };
    document.addEventListener('touchstart', onTouchStart, { passive: true });
    document.addEventListener('touchend', onTouchEnd, { passive: true });
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('touchstart', onTouchStart);
      document.removeEventListener('touchend', onTouchEnd);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [restart, select]);

  return { activeIndex, scanning, start, stop, select };
};
