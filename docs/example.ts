/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * Puts the first eight AES67 transmitters of the Audio Tap (a TX-8) on a page. Its keys switch them on and off.
 * Why: the shortest use of a face of this repository outside the XTM (Ward-Beck XTM console)'s views.
 */
import { Tx8 } from '../src';

/** Shows one TX-8 in `el`. It reads the Tap only while `el` shows. Gives the function that removes it. */
export function showTransmitters(element: HTMLElement): () => void {
  const transmit8 = new Tx8(element, { banks: 1 });
  return () => { transmit8.dispose(); element.replaceChildren(); };
}
