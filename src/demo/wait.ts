/** Адрес с параметрами: содержимое не показываем, пока браузер не разберёт, что именно открыть. Отметку снимает Bar. */
export const WAIT = "if(location.search)document.documentElement.setAttribute('data-wait','')";
