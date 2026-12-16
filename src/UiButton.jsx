// From Uiverse.io by mrhyddenn - https://uiverse.io/mrhyddenn/tricky-baboon-12
// MIT License, Copyright (c) mrhyddenn
import React from 'react';

export default function UiButton({ children, className = '', type = 'button', ...props }) {
  return <button type={type} className={`uv-btn ${className}`} {...props}>
    <span className="uv-btn-lg">
      <span className="uv-btn-sl" aria-hidden="true"/>
      <span className="uv-btn-text">{children}</span>
    </span>
  </button>;
}
