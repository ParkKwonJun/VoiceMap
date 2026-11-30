import * as Speech from 'expo-speech';

let isSpeaking = false;

export const speak = (text, options = {}) => {
  Speech.stop();
  Speech.speak(text, {
    language: 'ko-KR',
    pitch: 1.0,
    rate: 0.9,
    onStart: () => { isSpeaking = true; },
    onDone: () => { isSpeaking = false; },
    onError: () => { isSpeaking = false; },
    ...options,
  });
};

export const speakQueue = (texts) => {
  if (!texts.length) return;
  let index = 0;
  const next = () => {
    if (index < texts.length) {
      Speech.speak(texts[index], {
        language: 'ko-KR',
        rate: 0.9,
        onDone: () => {
          index++;
          next();
        },
      });
    }
  };
  Speech.stop();
  next();
};

export const stopSpeech = () => {
  Speech.stop();
  isSpeaking = false;
};
