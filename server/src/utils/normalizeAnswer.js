// "hello world", "HELLO-WORLD" and "  Hello World! " all become "HELLOWORLD".
export const normalize = (val) => String(val ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
