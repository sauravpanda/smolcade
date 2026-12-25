//! Lua is C code using the WASI libc allocator. Rust must use the same one, or
//! both would manage the same memory without knowing about each other.

use std::{
    alloc::{GlobalAlloc, Layout},
    ffi::c_void,
    ptr::null_mut,
};

unsafe extern "C" {
    fn posix_memalign(out: *mut *mut c_void, align: usize, size: usize) -> i32;
    fn free(ptr: *mut c_void);
}

struct WasiAllocator;

unsafe impl GlobalAlloc for WasiAllocator {
    unsafe fn alloc(&self, layout: Layout) -> *mut u8 {
        let mut out = null_mut();
        let align = layout.align().max(size_of::<usize>());
        match unsafe { posix_memalign(&mut out, align, layout.size()) } {
            0 => out.cast(),
            _ => null_mut(),
        }
    }

    unsafe fn dealloc(&self, ptr: *mut u8, _: Layout) {
        unsafe { free(ptr.cast()) }
    }
}

#[global_allocator]
static ALLOCATOR: WasiAllocator = WasiAllocator;
