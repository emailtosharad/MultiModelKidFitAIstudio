/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React from 'react';
import { ShirtIcon } from './icons';

const Header: React.FC = () => {
  return (
    <header className="w-full py-5 px-4 md:px-8 bg-white border-b border-indigo-50 sticky top-0 z-40">
      <div className="flex items-center gap-3">
          <ShirtIcon className="w-7 h-7 text-indigo-600" />
          <h1 className="text-2xl font-serif font-bold tracking-tight text-indigo-900">
            KidFit <span className="text-indigo-400 font-sans text-sm tracking-normal font-medium">Try-On</span>
          </h1>
      </div>
    </header>
  );
};

export default Header;