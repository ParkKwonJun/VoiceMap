import { useCallback, useEffect, useRef, useState } from 'react';

export default function useVoiceSpeech() {
  const recognitionRef = useRef(null);
  const finishRecognitionRef = useRef(null);
  const recognitionGenerationRef = useRef(0);
  const speechFinishRef = useRef(null);
  const audioEnabledRef = useRef(false);
  const unsupportedWarningRef = useRef(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [speechError, setSpeechError] = useState('');
  const recognitionSupported = typeof window !== 'undefined'
    && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  const unlock = useCallback(() => {
    audioEnabledRef.current = true;
  }, []);

  const speak = useCallback((text) => new Promise((resolve) => {
    if (!audioEnabledRef.current || !text || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') {
      resolve();
      return;
    }
    if (speechFinishRef.current) speechFinishRef.current();
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ko-KR';
    utterance.rate = 1;
    utterance.pitch = 1;
    const finish = () => {
      if (speechFinishRef.current !== finish) return;
      speechFinishRef.current = null;
      setSpeaking(false);
      resolve();
    };
    speechFinishRef.current = finish;
    utterance.onstart = () => {
      if (speechFinishRef.current === finish) setSpeaking(true);
    };
    utterance.onend = finish;
    utterance.onerror = finish;
    try {
      window.speechSynthesis.speak(utterance);
    } catch (error) {
      console.warn('음성 출력을 시작하지 못했습니다.', error);
      finish();
    }
  }), []);

  const cancel = useCallback(() => {
    window.speechSynthesis?.cancel();
    if (speechFinishRef.current) speechFinishRef.current();
    recognitionGenerationRef.current += 1;
    finishRecognitionRef.current?.('');
    finishRecognitionRef.current = null;
    recognitionRef.current?.abort();
    setSpeaking(false);
    setListening(false);
  }, []);

  const announceUnsupported = useCallback(() => {
    if (recognitionSupported || unsupportedWarningRef.current) return Promise.resolve();
    unsupportedWarningRef.current = true;
    const message = '이 브라우저는 음성 인식을 지원하지 않습니다. 입력창에 직접 입력해주세요.';
    setSpeechError(message);
    return speak(message);
  }, [recognitionSupported, speak]);

  const listen = useCallback(() => new Promise((resolve) => {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      announceUnsupported();
      resolve('');
      return;
    }
    recognitionGenerationRef.current += 1;
    const generation = recognitionGenerationRef.current;
    recognitionRef.current?.abort();
    let attempts = 0;
    let settled = false;
    let retrying = false;

    const finish = (value) => {
      if (settled) return;
      settled = true;
      if (finishRecognitionRef.current === finish) finishRecognitionRef.current = null;
      if (generation === recognitionGenerationRef.current) setListening(false);
      resolve(value);
    };
    finishRecognitionRef.current?.('');
    finishRecognitionRef.current = finish;

    const retryAfterNoSpeech = () => {
      if (settled || retrying) return;
      if (attempts >= 2) {
        const message = '잘 못 들었어요. 음성 입력 버튼을 눌러 다시 시작해주세요.';
        setSpeechError(message);
        speak(message);
        finish('');
        return;
      }
      attempts += 1;
      retrying = true;
      setListening(false);
      const message = '잘 못 들었어요. 다시 말씀해주세요.';
      setSpeechError(message);
      speak(message).then(() => {
        if (settled || generation !== recognitionGenerationRef.current) return;
        retrying = false;
        startRecognition();
      });
    };

    const startRecognition = () => {
      if (settled || generation !== recognitionGenerationRef.current) return;
      let recognition;
      try {
        recognition = new Recognition();
      } catch (error) {
        console.warn('음성 인식을 초기화하지 못했습니다.', error);
        const message = '음성 인식을 시작하지 못했습니다. 음성 입력 버튼을 눌러 다시 시작해주세요.';
        setSpeechError(message);
        speak(message);
        finish('');
        return;
      }
      recognitionRef.current = recognition;
      let receivedFinalResult = false;
      recognition.lang = 'ko-KR';
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.onstart = () => {
        if (generation !== recognitionGenerationRef.current) return;
        setListening(true);
        setSpeechError('');
      };
      recognition.onresult = (event) => {
        const finalResult = Array.from(event.results).filter((result) => result.isFinal);
        if (finalResult.length) {
          receivedFinalResult = true;
          finish(finalResult.map((result) => result[0].transcript).join('').trim());
        }
      };
      recognition.onerror = (event) => {
        if (generation !== recognitionGenerationRef.current || settled) return;
        if (event.error === 'no-speech') {
          retryAfterNoSpeech();
          return;
        }
        const message = event.error === 'not-allowed' || event.error === 'service-not-allowed'
          ? '마이크 권한이 필요해요. 브라우저 설정에서 허용해주세요.'
          : event.error === 'network'
            ? '음성 인식 네트워크 오류입니다. 음성 입력 버튼을 눌러 다시 시작해주세요.'
            : '음성을 인식하지 못했습니다. 음성 입력 버튼을 눌러 다시 시작해주세요.';
        setSpeechError(message);
        speak(message);
        finish('');
      };
      recognition.onend = () => {
        if (generation !== recognitionGenerationRef.current || settled || retrying) return;
        setListening(false);
        if (!receivedFinalResult) retryAfterNoSpeech();
        else finish('');
      };
      try {
        recognition.start();
      } catch (error) {
        console.warn('음성 인식을 시작하지 못했습니다.', error);
        const message = '음성 인식을 시작하지 못했습니다. 음성 입력 버튼을 눌러 다시 시작해주세요.';
        setSpeechError(message);
        speak(message);
        finish('');
      }
    };

    startRecognition();
  }), [announceUnsupported, speak]);

  useEffect(() => () => {
    window.speechSynthesis?.cancel();
    if (speechFinishRef.current) speechFinishRef.current();
    recognitionGenerationRef.current += 1;
    finishRecognitionRef.current?.('');
    recognitionRef.current?.abort();
  }, []);

  return { listening, speaking, speechError, speak, listen, cancel, unlock, recognitionSupported, announceUnsupported };
};
