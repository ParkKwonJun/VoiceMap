window.useVoiceSpeech = function useVoiceSpeech() {
  const { useCallback, useEffect, useRef, useState } = React;
  const recognitionRef = useRef(null);
  const callbackRef = useRef(null);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [speechError, setSpeechError] = useState('');

  const cancel = useCallback(() => {
    window.speechSynthesis?.cancel();
    recognitionRef.current?.abort();
    setSpeaking(false);
    setListening(false);
  }, []);

  const speak = useCallback((text) => new Promise((resolve) => {
    if (!text || !window.speechSynthesis) {
      resolve();
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ko-KR';
    utterance.rate = 1;
    utterance.pitch = 1;
    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => { setSpeaking(false); resolve(); };
    utterance.onerror = () => { setSpeaking(false); resolve(); };
    window.speechSynthesis.speak(utterance);
  }), []);

  const listen = useCallback(() => new Promise((resolve) => {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      setSpeechError('이 브라우저는 음성 인식을 지원하지 않습니다.');
      resolve('');
      return;
    }
    recognitionRef.current?.abort();
    const recognition = new Recognition();
    recognitionRef.current = recognition;
    callbackRef.current = resolve;
    recognition.lang = 'ko-KR';
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.onstart = () => { setListening(true); setSpeechError(''); };
    recognition.onresult = (event) => {
      const transcript = Array.from(event.results).map((result) => result[0].transcript).join('');
      if (event.results[event.results.length - 1].isFinal) {
        callbackRef.current?.(transcript.trim());
        callbackRef.current = null;
      }
    };
    recognition.onerror = (event) => {
      setSpeechError(event.error === 'not-allowed' ? '마이크 권한을 허용해주세요.' : '음성을 인식하지 못했습니다.');
      callbackRef.current?.('');
      callbackRef.current = null;
      setListening(false);
    };
    recognition.onend = () => {
      setListening(false);
      callbackRef.current?.('');
      callbackRef.current = null;
    };
    try {
      recognition.start();
    } catch (error) {
      setListening(false);
      setSpeechError('음성 인식을 시작하지 못했습니다.');
      callbackRef.current?.('');
      callbackRef.current = null;
    }
  }), []);

  useEffect(() => () => {
    window.speechSynthesis?.cancel();
    recognitionRef.current?.abort();
  }, []);

  return { listening, speaking, speechError, speak, listen, cancel };
};
