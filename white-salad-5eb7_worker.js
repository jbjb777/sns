export default {

  async fetch(request, env) {

    const allowedOrigins = [
      'https://sharer.r-e.kr',
      'https://beta.sharer.r-e.kr',
      'https://sharer.jbjb.r-e.kr',
      'http://127.0.0.1:8000',
      'http://localhost:3000',
      'http://127.0.0.1:5500',
      'http://127.0.0.1:8080',
    ];
    const requestOrigin = request.headers.get('Origin') || '';
    const allowedOrigin = allowedOrigins.includes(requestOrigin)
      ? requestOrigin
      : 'https://sharer.r-e.kr';

    // =========================
    // CORS
    // =========================

    if(request.method === 'OPTIONS'){

      return new Response(null,{
        headers:{
          'Access-Control-Allow-Origin':
            allowedOrigin,

          'Access-Control-Allow-Methods':
            'POST, OPTIONS',

          'Access-Control-Allow-Headers':
            'Content-Type'
        }
      });

    }

    const url =
      new URL(request.url);

    // =========================
    // 인증번호 확인
    // =========================

    if(
      url.pathname === '/verify' &&
      request.method === 'POST'
    ){

      try{

        const body =
          await request.json();

        const email =
          body.email;

        const code =
          body.code;

        if(!email || !code){

          return new Response(

            JSON.stringify({
              success:false,
              error:'missing data'
            }),

            {
              status:400,

              headers:{
                'Content-Type':
                  'application/json',

                'Access-Control-Allow-Origin':
                  allowedOrigin
              }
            }

          );

        }

        const savedCode =
          await env.VERIFY_CODES.get(email);

        const success =
          savedCode === code;

        if(success){

          await env.VERIFY_CODES.delete(email);

        }

        return new Response(

          JSON.stringify({
            success
          }),

          {
            headers:{
              'Content-Type':
                'application/json',

              'Access-Control-Allow-Origin':
                allowedOrigin
            }
          }

        );

      }catch(err){

        return new Response(

          JSON.stringify({
            success:false,
            error:err.message
          }),

          {
            status:500,

            headers:{
              'Content-Type':
                'application/json',

              'Access-Control-Allow-Origin':
                allowedOrigin
            }
          }

        );

      }

    }

    // =========================
    // 인증번호 메일 보내기
    // =========================

    if(request.method !== 'POST'){

      return new Response(
        'Method Not Allowed',
        {
          status:405
        }
      );

    }

    try{

      const body =
        await request.json();

      const email =
        body.email;

      if(!email){

        return new Response(

          JSON.stringify({
            error:'email required'
          }),

          {
            status:400,

            headers:{
              'Content-Type':
                'application/json',

              'Access-Control-Allow-Origin':
                allowedOrigin
            }
          }

        );

      }

      // =========================
      // 인증번호 생성
      // =========================

      const code =
        Math.floor(
          100000 + Math.random() * 900000
        ).toString();

      // =========================
      // KV 저장 (5분)
      // =========================

      await env.VERIFY_CODES.put(
        email,
        code,
        {
          expirationTtl:300
        }
      );

      // =========================
      // 이메일 전송
      // =========================

      const resendResponse =
        await fetch(
          'https://api.resend.com/emails',
          {
            method:'POST',

            headers:{
              'Authorization':
                'Bearer ' +
                env.RESEND_API_KEY,

              'Content-Type':
                'application/json'
            },

            body:JSON.stringify({

              from:
                'Sharer 인증 <verify@sharer.r-e.kr>',

              to:[email],

              subject:
                '[Sharer] 이메일 인증',

              html:`

<!DOCTYPE html>
<html lang="ko">
<body style="
margin:0;
padding:40px 20px;
background:#000;
font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;
">

<table
width="100%"
cellpadding="0"
cellspacing="0"
border="0"
>
<tr>
<td align="center">

<table
width="520"
cellpadding="0"
cellspacing="0"
border="0"
style="
background:#111;
border:1px solid #1e1e1e;
border-radius:28px;
padding:42px 34px;
text-align:center;
"
>

<tr>
<td>

<div style="
width:82px;
height:82px;
margin:0 auto 24px;
border-radius:24px;
background:linear-gradient(135deg,#4a57de,#7a3fbb);
line-height:82px;
font-size:38px;
color:white;
">
📧
</div>

<h1 style="
margin:0 0 14px;
font-size:28px;
font-weight:700;
color:white;
">
이메일 인증
</h1>

<p style="
margin:0 0 30px;
color:#888;
font-size:15px;
line-height:1.7;
">
Sharer 계정 연결을 위해<br>
아래 인증번호를 입력해주세요.
</p>

<div style="
font-size:48px;
font-weight:700;
letter-spacing:10px;
color:white;
margin:30px 0;
">
${code}
</div>

<p style="
color:#666;
font-size:13px;
">
5분 안에 입력해주세요.
</p>

<p style="
margin-top:32px;
font-size:11px;
color:#555;
line-height:1.6;
">
Sharer • 2026 • JBJB
</p>

</td>
</tr>
</table>

</td>
</tr>
</table>

</body>
</html>

              `

            })

          }
        );

      const resendText =
        await resendResponse.text();

      return new Response(

        resendText,

        {
          status:resendResponse.status,

          headers:{
            'Content-Type':
              'application/json',

            'Access-Control-Allow-Origin':
              allowedOrigin
          }
        }

      );

    }catch(err){

      return new Response(

        JSON.stringify({
          error:err.message
        }),

        {
          status:500,

          headers:{
            'Content-Type':
              'application/json',

            'Access-Control-Allow-Origin':
              allowedOrigin
          }
        }

      );

    }

  }

}