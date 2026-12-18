/*
 * JavaScript port of the original ARMv6 CalculatorController state machine.
 * Recovered from the supplied Mach-O's Objective-C method table and ARM
 * routines: _digitPress:, _clearDisplay, _periodPress, _operatorPress,
 * _checkMultiplications, _equals, _mPlusPress, _mMinusPress, and _mRMCPress.
 * The original app called UIKit; this class keeps its calculator semantics
 * while replacing UIKit's event/display layer with browser canvas code.
 */
export class CalculatorPort {
  constructor(){this.memory=0;this.hasMemory=false;this.memoryClearArmed=false;this.resetExpression()}
  resetExpression(){this.input='0';this.startNew=true;this.decimalPlaces=0;this.pending=null;this.term=null;this.sum=null;this.sumSign=1;this.repeatOperator=null;this.repeatValue=null;this.error=false;this.opSnapshot=null}
  get display(){return this.error?'Error':this.input}
  value(){return Number(this.input)||0}
  setValue(n){if(!Number.isFinite(n)){this.error=true;this.input='Error';return}const fixed=Number(n.toPrecision(11));this.input=String(fixed);if(this.input.length>12)this.input=fixed.toExponential(5);this.decimalPlaces=(this.input.split('.')[1]||'').length;this.startNew=true}
  digit(d){if(this.error)this.resetExpression();if(this.startNew){this.input='0';this.decimalPlaces=0;this.startNew=false}if(this.input.replace('-','').replace('.','').length>=9)return;if(this.decimalPlaces>=8)return;if(this.input==='0'&&d==='0'&&!this.input.includes('.'))return;this.input=this.input==='0'&&d!=='0'?d:this.input+d;if(this.input.includes('.'))this.decimalPlaces=this.input.length-this.input.indexOf('.')-1}
  period(){if(this.error)this.resetExpression();if(this.startNew){this.input='0';this.startNew=false;this.decimalPlaces=0}if(!this.input.includes('.'))this.input+='.'}
  applyPending(){if(!this.pending||this.term===null)return this.value();const b=this.value();let result=this.term;if(this.pending==='×')result*=b;else if(this.pending==='÷')result=b===0?NaN:result/b;this.setValue(result);this.pending=null;this.term=null;return this.value()}
  commitSum(){const current=this.pending?this.applyPending():this.value();if(this.sum===null)this.sum=current;else this.sum+=this.sumSign*current;return current}
  operator(op){if(this.error)this.resetExpression();
    // Pressing a second operator right after another replaces it instead of applying the display twice.
    if(this.opSnapshot)Object.assign(this,this.opSnapshot);
    const {input,startNew,decimalPlaces,pending,term,sum,sumSign,repeatOperator,repeatValue}=this;
    this.opSnapshot={input,startNew,decimalPlaces,pending,term,sum,sumSign,repeatOperator,repeatValue};
    if(op==='×'||op==='÷'){
      if(this.pending){this.applyPending()}
      if(this.sum===null&&this.term===null)this.term=this.value();else if(this.term===null)this.term=this.value();
      this.pending=op;this.startNew=true;this.repeatOperator=null;return
    }
    const current=this.commitSum();this.sumSign=op==='−'?-1:1;this.startNew=true;this.repeatOperator=op;this.repeatValue=current;this.pending=null;this.term=null
  }
  equals(){if(this.error){this.resetExpression();return}
    if(this.pending){const op=this.pending,b=this.value(),left=this.term;const result=op==='×'?left*b:b===0?NaN:left/b;this.setValue(result);this.repeatOperator=op;this.repeatValue=b;this.pending=null;this.term=null;if(this.sum!==null){const total=this.sum+this.sumSign*this.value();this.setValue(total);this.sum=null;this.sumSign=1}}
    else if(this.sum!==null){const rhs=this.value(),total=this.sum+this.sumSign*rhs;this.repeatOperator=this.sumSign<0?'−':'+';this.repeatValue=rhs;this.setValue(total);this.sum=null;this.sumSign=1}
    else if(this.repeatOperator&&this.repeatValue!==null){const a=this.value(),b=this.repeatValue;let result=this.repeatOperator==='+'?a+b:this.repeatOperator==='−'?a-b:this.repeatOperator==='×'?a*b:this.repeatOperator==='÷'?(b===0?NaN:a/b):a;this.setValue(result)}
    this.startNew=true
  }
  press(k){if(!k)return;if(!['+','−','×','÷'].includes(k))this.opSnapshot=null;if(/^\d$/.test(k)){this.digit(k);this.memoryClearArmed=false;return}
    if(k==='.')return this.period();if(k==='C'){this.resetExpression();return}
    if(k==='=')return this.equals();if(['+','−','×','÷'].includes(k))return this.operator(k);
    if(k==='m+'){this.memory+=this.value();this.hasMemory=true;this.memoryClearArmed=false;return}
    if(k==='m−'){this.memory-=this.value();this.hasMemory=true;this.memoryClearArmed=false;return}
    if(k==='mrc'){if(this.memoryClearArmed){this.memory=0;this.hasMemory=false;this.memoryClearArmed=false}else{this.setValue(this.hasMemory?this.memory:0);this.memoryClearArmed=true}}
  }
}
