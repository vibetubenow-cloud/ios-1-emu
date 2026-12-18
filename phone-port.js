/*
 * Browser port of the supplied ARMv6 MobilePhone dialer behavior.
 * The binary exposes phonePad:appendString:, phonePadDeleteLastDigit,
 * _callButtonPressed, and _updateCallButtonEnabledState. The web version
 * reproduces number entry and call-button state; actual CoreTelephony calls
 * are replaced by a local visual call state because a browser has no baseband.
 */
export class PhonePort {
  constructor(){this.number='';this.callState='idle'}
  get canCall(){return this.number.length>0&&/^[0-9*#+]+$/.test(this.number)}
  appendString(value){if(!/^[0-9*#+]+$/.test(value)||this.number.length>=32)return;this.number+=value;this.callState='idle'}
  deleteLastDigit(){this.number=this.number.slice(0,-1);this.callState='idle'}
  callButtonPressed(){if(!this.canCall)return false;this.callState='calling';return true}
  endCall(){this.callState='ended'}
}
