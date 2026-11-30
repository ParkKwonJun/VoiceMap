function getStorageItem(key, fallback = null) {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch (error) {
    console.warn(`브라우저 저장소에서 ${key} 값을 읽지 못했습니다.`, error);
    return fallback;
  }
}

function setStorageItem(key, value) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (error) {
    console.warn(`브라우저 저장소에 ${key} 값을 저장하지 못했습니다.`, error);
    return false;
  }
}

function removeStorageItem(key) {
  try {
    localStorage.removeItem(key);
    return true;
  } catch (error) {
    console.warn(`브라우저 저장소에서 ${key} 값을 삭제하지 못했습니다.`, error);
    return false;
  }
}

export { getStorageItem, setStorageItem, removeStorageItem };
