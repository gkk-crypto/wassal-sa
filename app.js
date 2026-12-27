const form=document.getElementById('requestForm');
const API_BASE='https://wassal-api.onrender.com';
document.getElementById('year').textContent=new Date().getFullYear();
document.querySelectorAll('[data-service]').forEach(link=>link.addEventListener('click',()=>{document.getElementById('service').value=link.dataset.service;}));

form.addEventListener('submit',async event=>{
  event.preventDefault();
  const message=document.getElementById('formMessage');
  const payload={
    service:document.getElementById('service').value,
    name:document.getElementById('name').value.trim(),
    phone:document.getElementById('phone').value.trim(),
    city:document.getElementById('city').value,
    details:document.getElementById('details').value.trim()
  };
  if(!payload.name||!payload.phone||!payload.service||payload.details.length<4){
    message.textContent='يرجى إكمال الحقول المطلوبة والتفاصيل.';
    return;
  }
  const button=form.querySelector('button[type="submit"]');
  button.disabled=true;
  button.textContent='جارٍ إرسال الطلب...';
  message.textContent='';
  try{
    const response=await fetch(API_BASE+'/api/orders',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify(payload)
    });
    const result=await response.json();
    if(!response.ok){
      message.textContent=result.message||'لم نتمكن من تسجيل الطلب الآن. حاول لاحقًا.';
      return;
    }
    message.textContent='تم استلام طلبك رقم '+result.order.id+' للمراجعة. سنحدد السعر قبل إرسال رابط الدفع.';
    form.reset();
  }catch(error){
    message.textContent='تعذر الاتصال بالخدمة حاليًا. لم يتم تسجيل الطلب أو تحصيل أي مبلغ.';
  }finally{
    button.disabled=false;
    button.innerHTML='إرسال الطلب <span>←</span>';
  }
});
