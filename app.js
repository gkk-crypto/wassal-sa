const form=document.getElementById('requestForm');
document.getElementById('year').textContent=new Date().getFullYear();
document.querySelectorAll('[data-service]').forEach(link=>link.addEventListener('click',()=>{document.getElementById('service').value=link.dataset.service;}));
form.addEventListener('submit',event=>{
 event.preventDefault();
 const name=document.getElementById('name').value.trim();
 const phone=document.getElementById('phone').value.trim();
 const service=document.getElementById('service').value;
 const message=document.getElementById('formMessage');
 if(!name||!phone||!service){message.textContent='يرجى إكمال الحقول المطلوبة.';return;}
 if(!/^[+0-9٠-٩۰-۹\\s()-]{8,20}$/.test(phone)){message.textContent='تحقق من رقم الجوال ثم حاول مرة أخرى.';return;}
 message.textContent='تم التحقق من النموذج محليًا فقط. هذه نسخة تجريبية ولا يتم إرسال الطلب أو حفظه أو إسناده لمندوب.';
 message.scrollIntoView({behavior:'smooth',block:'nearest'});
});
