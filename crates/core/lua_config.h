/*
** Included before every file of the vendored Lua (see build.rs). It replaces
** the parts of Lua whose results depend on the C library or on memory layout.
*/
#if defined(__wasi__) /* lprefix.h hides a function that ltablib.c needs */
#include <stdlib.h>
#endif
#include "lprefix.h"

#include <stdarg.h>
#include <stdio.h>
#include <string.h>

#define LUA_CORE /* as Lua's own files do before including luaconf.h */
#include "luaconf.h"

/* `^`: C `pow` rounds differently per platform. Defined in src/script.rs. */
double smolcade_pow(double x, double y);
#define luai_numpow(L, a, b) \
  ((void)L, (b == 2) ? (a) * (a) : smolcade_pow(a, b))

/* The default hash seed comes from the clock and from memory addresses. It
** decides table layout, and so what `#t` gives for a table with holes. */
#define luai_makeseed(L) 0

/* C libraries differ in how they write hex floats, and in how they round long
** ones when reading. Without these macros Lua uses its own code. */
#undef lua_number2strx
#undef lua_strx2number

/* 0/0 has its sign bit set on x86 but not on ARM, so libc prints "-nan" or
** "nan". `%p` prints an address. Every other conversion is exact. */
static int smolcade_snprintf(char *out, size_t size, const char *format, ...) {
  char kind = format[strlen(format) - 1];
  const char *text = NULL;
  int n;
  va_list args;
  va_start(args, format);
  if (kind == 'p')
    text = "(hidden)";
  else if (strchr("efgEG", kind) != NULL) {
    va_list copy;
    double x;
    va_copy(copy, args);
    x = va_arg(copy, double);
    va_end(copy);
    if (x != x) text = (kind == 'E' || kind == 'G') ? "NAN" : "nan";
  }
  if (text == NULL)
    n = vsnprintf(out, size, format, args);
  else { /* keep only the width and the '-' flag */
    int left = 0, width = 0;
    const char *f = format + 1;
    for (; *f != '\0' && strchr("-+ #0", *f) != NULL; f++) left |= *f == '-';
    for (; *f >= '0' && *f <= '9'; f++) width = width * 10 + (*f - '0');
    n = snprintf(out, size, "%*s", left ? -width : width, text);
  }
  va_end(args);
  return n;
}
#undef l_sprintf
#define l_sprintf(s, sz, f, i) smolcade_snprintf(s, sz, f, i)
