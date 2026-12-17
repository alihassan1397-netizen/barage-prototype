/* Pitlean website entry (Ali 08:04Z Dec 16): a red pulsing dot, "Press the globe to join".
   Signed out: the dot floats up, the website appears with "Not signed in. Access to the live map denied".
   Signed in: the dot grows and builds itself into a spinning globe (outline, latitude and longitude lines,
   then every land dot), which turns into the real 3D globe. Zoom in and you land on the live map as a spectator. */
(function () {
  'use strict';
  const LAND = "BxkCeyCfTCfzCgUCg1ChVCh2CiXCi4CjYCj5CkaCk7ClbCl8CmdCm9CneCn_DLgDL6DMUDMtDNHDNhDN7DPIDPhDP7DQVDQvDRIDRiDR8DSVDSvDTJDTjDT8DUWDUwD4VD4qD4_D5UD5qD5_D6UD6pD7pD8TD8oD89D9TD9oD99D-SD-nD-8D_SD_nD_8EAREAmEA8EBREBmEB7ECQElfElxEmDEmVEmnEm5EnLEndEpbEptEp_EqREqjEq1ErHErZErrEr9EsPEshEszEtFEtXEtpEt7EuNEufEuxEvDFS0FTEFTTFTiFUBFUQFUfFUvFU-FWpFW5FXIFXXFXnFX2FYFFYVFYkFYzFZDFZSFZhFZxFaAFaPFaeFauFa9FbMFbcFbrFb6FcKGA8GCAGCOGDtGD6GEIGEWGEjGExGE-GFMGFaGFnGF1GGCGGQGGdGGrGG5GHGGHUGHhGHvGH9GIKGIYGIlGIzGJAGJOGJcGvCGxUGxgGxtGx5GyFGyRGydGyqGy2GzCGzOGzaGznGzzGz_G0LG0XG0kG0wG08G1IG1UG1hG1tG15G2FG2RHcDHfKHfhHfsHf3HgCHgNHguHg5HhEHhPHhaHhmHhxHh8HiHHiSHidHioHizHi-IM0IORIObIOlIOvIPEIPOIPZIPjMW8MXDND5ND_Nw1Nw8OdzOd5Od_PK2PK8PLBP31P36P4AP_WP_cQk3Qk9QlCQrsQsiRR2RR8RSBRYuRZoR-1R-7R_AR_FR_KSGoSr6Sr-SsESsISsOSsSSyiSyoSysSyyTY6TY_TZETZJTZOTZSTezTfaTffTfkTfpTfuTfzUF5UF-UGCUGHUGMUGRUGWUGaUIuUIzUI4UI8ULyUL2UL7UMAUMYUMdUMhUMmUMrUMwUM0Uy5Uy-UzDUzHUzMUzRUzVUzaUzfU1wU10U15U1-U2CU4vU40U45U49U5CU5HU5LU5QU5VU5aU5eU5jU5oU5sU5xU52Vf6Vf-VgDVgIVgMVgRVgVVgaVgfVgjVitVixVi2Vi6Vi_VjEVlyVl2Vl7VmAVmEVmJVmNVmSVmXVmbVmgVmkVmpVmuVmyVm3WM_WNDWNIWNMWNRWNVWNaWNeWNjWPqWPuWPzWP3WP8WQAWQFWQJWSwWS0WS5WS9WTCWTGWTLWTPWTUWTYWTdWThWTmWTqWTvWTzWT4W5_W6DW6IW6MW6RW6VW6aW6eW6iW6nW8nW8rW8wW80W85W89W9BW9GW9KW9gW9lW_uW_yW_3W_7W__XAEXAIXANXARXAVXAaXAeXAjXAnXAsXAwXA0XA5Xm_XnEXnIXnMXnRXnVXnZXneXniXnmXnrXnvXppXptXpxXp2Xp6Xp-XqDXqHXqLXqhXqlXssXswXs0Xs5Xs9XtBXtGXtKXtOXtTXtXXtbXtgXtkXtoXttXtxXt1YT9YUBYUFYUKYUOYUSYUWYUbYUfYUjYUoYUsYUwYU0YWkYWoYWsYWxYW1YW5YW-YXCYXGYXKYXgYXkYXoYZyYZ2YZ6YZ-YaDYaHYaLYaQYaUYaYYacYahYalYapYauYayZA-ZBDZBHZBLZBPZBUZBYZBcZBgZBkZBpZBtZBxZB1ZDkZDoZDsZDwZD0ZD5ZD9ZEBZEFZEKZEOZEjZEnZG8ZHAZHEZHIZHMZHRZHVZHZZHdZHiZHmZHqZt8ZuAZuEZuIZuNZuRZuVZuZZudZuhZumZuqZuuZuyZu2ZwjZwnZwsZwwZw0Zw4Zw8ZxBZxFZxJZxNZxRZxVZxiZxmZxqZ0BZ0FZ0JZ0OZ0SZ0WZ0aZ0jZ0nZ0raaxaa1aa5aa9abCabGabKabOabSabWabaabeabjabnabrabvabzab3adjadnadradvadzad4ad8aeAaeEaeIaeMaeQaeVaeZaepahCahGahLahPahTahjahobHwbH0bH4bH8bIAbIEbIIbINbIRbIVbIZbIdbIhbIlbIpbItbIybI2bI6bKlbKpbKtbKxbK1bK5bK9bLCbLGbLKbLObLSbLWbLrbOPbOTbOYbOkb0tb0xb02b06b0-b1Cb1Gb1Kb1Ob1Sb1Wb1ab1eb1ib1mb1qb1vb1zb13b17b3kb3pb3tb3xb31b35b39b4Bb4Fb4Jb4Nb4Rb4Vb7lchschwch0ch4ch8ciAciFciJciNciRciVciZcidcihcilcipcitcixci1ci5ci9cjBckickmckqckuckyck3ck7ck_clDclHclLclPclTclXcolcotcoxdOrdOvdOzdO3dO7dO_dPDdPHdPLdPPdPTdPXdPbdPfdPjdPndPrdPwdP0dP4dP8dQAdRkdRodRsdRwdR0dR4dR8dSAdSEdSIdSMdSQdSUdUddUhdUldUpdVedVidVmdVqdVudWCd7nd7rd7vd7zd73d77d7_d8Dd8Hd8Ld8Pd8Td8Xd8bd8fd8jd8nd8rd8wd80d84d88d-gd-kd-od-sd-wd-0d-4d-8d_Ad_Ed_Id_Md_Qd_UeBZeB9eCeeCieCmeCqeoqeoueoyeo2eo6eo-epCepGepKepOepSepWepaepeepiepmepqepuepyep2ereeriermerqerueryer2er6er-esCesGesKesOesSesWeuWeuaeumeuqeuueu2eu6evKevSevaeveevifVqfVufVyfV2fV6fV-fWCfWGfWKfWOfWSfWWfWafWefWifWmfWqfYafYefYifYmfYqfYufYyfY2fY6fY-fZCfZGfZKfZOfZSfZWfZafbSfbWfbmfbqfbufbyfcOfcSgCqgCugCygC2gC6gC-gDCgDGgDKgDOgDSgDWgDagDegDigFegFigFmgFqgFugFygF2gF6gF-gGCgGGgGKgGOgGSgGWgGagGegIOgISgImgIqgIugIygI6gvugvygv2gv6gv-gwCgwGgwKgwOgwSgwWgwagwegwigyegyigymgyqgyugyygy2gy6gy-gzCgzGgzKgzOgzSgzWgzagzegzig1Og1Wg1qg1ug1yhcvhczhc3hc7hc_hdDhdHhdLhdPhdThdXhdbhe4he8hfEhfUhfYhfchfghfkhfohfshfwhf0hf4hf8hgAhgEhgIhgMhgQhgUhgYhgchgghglhgphiJhiRhiVhixhi1iJviJziJ3iJ7iJ_iKDiKHiKLiKPiL0iL4iL8iMAiMEiMIiMMiMQiMUiMYiMciMgiMkiMoiMsiMwiM0iM4iM8iNAiNEiNIiNMiNQiNUiNYiNciNgiNliNpiOpiPRiQBi2oi2si2wi20i24i28i3Ai3Fi3Ji3Ni4ui4yi42i46i4-i5Ci5Gi5Ki5Oi5Si5Wi5ai5ei5ii5mi5qi5ui5yi53i57i5_i6Di6Hi6Li6Pi6Ti6Xi6bi6fi6ji6ni6ri7kjjdjj2jj6jj-jlsjlwjl0jl4jl8jmAjmEjmIjmMjmQjmUjmYjmcjmgjmkjmpjmtjmxjm1jm5jm9jnBjnFjnJjnNjnRjnVjnZjndjnqjnujojjonjpXjpcjpgjp8kQbkQfkSnkSrkSvkSzkS4kS8kTAkTEkTIkTMkTQkTUkTYkTdkThkTlkTpkTtkTxkT1kT5kT9kUCkUGkUKkUOkUSkUWkUakUjkVgkVkkVokWNkWWkWakWekWikW7kW_k9Qk9Uk9Yk9ck9gk_pk_tk_xk_1k_6k_-lAClAGlAKlAOlASlAWlAblAflAjlAnlArlAvlAzlA4lA8lBAlBElBIlBMlBQlBVlBZlBhlBllBplCflCjlCnlDNlDRlDVlDZlDdlDhlD6lqBlqFlqKlqOlqSlqWlsplstlsxls1ls5ls-ltCltGltKltOltSltXltbltfltjltnltsltwlt0lt4lt8luBluFluJluNluRluVlueluilumluqluvluzlvdlvhlvllvplwGlwLlwPlwTlwXlwblw9mVRmW7mW_mXDmXHmXUmXYmX6mZomZsmZxmZ1mZ5mZ9maCmaGmaKmaOmaTmaXmabmafmakmaomasmawma0ma5ma9mbBmbFmbKmbOmbSmbbmbfmbjmbnmbsmbwmb0mb4mcamcemcjmcnmcrmcvmdEmdJmdNmdRmdVmdamdinD4nD8nEBnEFnEWnEsnEwnGonGsnGwnG1nG5nG9nHCnHGnHKnHOnHTnHXnHbnHgnHknHonHsnHxnH1nH5nH-nICnIGnIKnIPnIXnIcnIgnIknIonItnIxnI1nI6nJcnJgnJknJpnJtnJxnJ2nKCnKHnKLnKPnKUnKYnKcnKlnw2nw6nw-nxDnxlnznnzsnzwnz0nz5nz9n0Bn0Gn0Kn0Pn0Tn0Xn0cn0gn0kn0pn0tn0xn02n06n0-n1Dn1Hn1Ln1Yn1dn1hn1ln1qn1un1yn13n17n2Vn2Zn2en2in2mn2rn2vn2zn24n28n3An3Fn3Jn3Nn3Sn3Wn3an3fn3jn3nn3sn3wn35odwod0od4od9oeBogtogyog2og7og_ohEohIohMohRohVohaoheohjohnohrohwoh0oh5oh9oiBoiGoiKoiToiYoicoigoiloipoiuoi2ojRojVojaojeojjojnojrojwoj0oj5oj9okCokGokKokPokTokYokcokgoklokpokuokyok7pKlpKupKypK3pK7pLApLEpLkpNvpN0pN4pN9pOBpOGpOKpOPpOTpOYpOcpOhpOlpOqpOupOzpO3pO8pPApPFpPJpPSpPXpPbpPgpPkpPppP2pP7pP_pQEpQIpQNpQRpQWpQapQfpQjpQopQspQxpQ1pQ6pQ-pRDpRHpRMpRQpRVpRZpRepRipRnpRrpRwpR0p3sp3wp31p36p3-p4Dp4Hp4jp62p66p6_p7Dp7Ip7Np7Rp7Wp7ap7fp7kp7op7tp7xp72p76p7_p8Ep8Ip8Np8Rp8Wp8bp8fp8kp8op8xp82p87p8_p9Ep9Ip9Np9Sp9Wp9bp9fp9kp9pp9tp9yp92p97p9_p-Ep-Jp-Np-Sp-Wp-bp-gp-kp-pp-tp-yp-2p-7qkhqkqqkvqkzqk4qk9qlBqlGqlLqlPqlUqlZqldqliqn4qn8qoBqoGqoKqoPqoUqoYqodqoiqomqo0qo5qo-qpHqpMqpQqpVqpaqpeqpjqpoqptqpxqp2qp7qp_qqEqqJqqNqqSqqXqqbqqgqqlqqpqquqqzqq3qq8qrBqrFqrKqrPqrTqrYqrdqrhqrmqrrqrvqr0qr5rRerRjrRorRtrRxrR2rR7rSArSFrSJrSOrSTrSYrScrShrSmrU6rU-rVDrVIrVNrVSrVWrVbrVgrWQrWUrWZrWerWjrWnrWsrWxrW2rW6rW_rXErXJrXOrXSrXXrXcrXhrXlrXqrXvrX0rX4rX9rYCrYHrYLrYQrYVrYarYfrYjrYorYtrYyrY2rZOr-Yr-dr-ir-nr-sr-wr-1r-6r-_r_Er_Jr_Or_Tr_Yr_dr_hr_mr_rsB-sCDsCIsCNsCSsCXsCcsDRsDWsDbsDgsDlsDqsDvsD0sD5sD-sECsEHsEMsERsEWsEbsEgsElsEqsEvsEzsE4sE9sFCsFHsFMsFRsFWsFbsFgsFksFpsFusFzsGHsGQsGVsGasGfsrWsrasrgsrksrqsrusr0sr4sr-ssCssIssMssSssWsscssgssmssqsu2su8svAsvUsvaswCswGswMswQswWswaswgswkswqsw4sw-sxCsxIsxMsxSsxWsxcsxgsxmsxqsxwsx0sx6sx-syEsyIsyOsySsyYsycsyisymsyssywsy2sy6szKszetYUtYZtYetYjtYotYttYztY4tY9tZCtZHtZMtZRtZXtZctZhtZmtZrtZwtb2tb7tcAtcFtcptc0tc-tdDtdItdNtdTtdYtddtditdntd3td8teBteGteLteQteVtebtegtelteqtevte0te5te_tfEtfJtfOtfTtfYtfdtfjtfotfttfytgHtgguFSuFXuFcuFiuFnuFsuFyuF3uF8uGBuGHuGMuGRuGXuGcuGhuGnuGsuGxuG2uI7uJAuJFuJbuJluJquJwuJ1uJ6uKFuKKuKPuKauKfuKluKquK6uK_uLEuLKuLPuLUuLauLfuLkuLpuLvuL0uL5uL_uMEuMJuMPuMUuMZuMeuMkuMpuMuuM0uM5uM-uNDuNJuyQuyVuybuyguymuyruyxuy2uy7uzBuzGuzMuzRuzXuzcuziuznuztuzyuz3u16u2Au2Fu2Lu2hu2ru2xu22u28u3du3iu3yu34u39u4Du4Iu4Ou4Tu4Zu4eu4ju4pu4uu40u45u4_u5Eu5Ku5Pu5Vu5au5fu5lu5qu5wu51u57u6Au6Gu6Lu6hu6mvfUvfavfgvflvfrvfxvf2vf8vgCvgHvgNvgTvgYvgevgkvgpvgvvg1vg6vhAvhLvjIvjOvjTvjZvjfvjqvjwvj1vj7vkBvkMvkXvkdvkjvk0vk5vk_vlFvlKvlQvlWvlbvlhvlnvlsvlyvl4vl9vmDvmJvmOvmUvmavmfvmlvmrvmwvm2vm8vnBvnHvnNvnSvnYwMSwMYwMewMkwMqwMvwM1wM7wNBwNHwNNwNTwNYwNewNkwNqwNwwN2wOBwOZwQIwQOwQUwQawQfwQlwQrwQxwQ3wQ9wRDwRIwROwRawRgwRmwRswRxwR3wR9wSDwSJwSPwSUwSawSgwSmwSswSywS4wS9wTDwTJwTPwTVwTbwThwTmwTswTywT4wT-wUEwUKwUPwUVwUbw5Xw5dw5jw5pw5vw51w58w6Cw6Iw6Ow6Uw6aw6gw6mw6sw6zw65w6_w7Fw7Xw9Fw9Lw9Rw9Xw9dw9jw9qw9ww92w98w-Cw-Iw-Ow-Uw-aw-gw-nw-tw-zw-5w-_w_Fw_Lw_Rw_Xw_dw_kw_qw_ww_2w_8xACxAIxAOxAUxAbxAhxAnxAtxAzxA5xA_xBFxBLxBRxBYxBexmJxmQxmWxmcxmjxmpxmvxm2xm8xnCxnJxnPxnWxncxnixnpxnvxn1xn8xoCxoJxoPxqCxqIxqOxqVxqbxqhxqoxquxq1xq7xrBxrIxrOxrUxrbxrhxroxruxr0xr7xsBxsHxsOxsUxsbxshxsnxsuxs0xs6xtBxtHxtOxtUxtaxthxtnxttxt0xt6xuAxuHxuNxuUxuaxugxunyTHyTOyTVyTbyTiyTpyTvyT2yT9yUDyUKyURyUXyUeyUryUyyU5yU_yVGyVNyVTyW3yXFyXSyXZyXfyXmyXtyXzyX6yYByYHyYOyYVyYbyYiyYpyYvyY2yY9yZDyZKyZRyZXyZeyZlyZryZyyZ5yZ_yaGyaNyaTyaayahyanyauya1ya7ybCybJybPybWybdybjycFzAFzAMzATzAazAhzAozAvzA2zA9zBEzBLzBSzBZzBgzBuzB1zB8zCDzCKzCRzD6zEBzEyzE5zFAzFHzFOzFVzFczFjzFqzFxzF4zF_zGGzGNzGUzGbzGizGpzGwzG3zG-zHFzHMzHTzHazHhzHozHvzH2zH9zIEzILzISzJDzJKztDztLztSztZzthztoztvzt3zt-zuFzuNzuUzuxzu5zvAzvHzw9zxazxizx4zx_zyGzyOzyVzyczykzyrzyzzy6zzBzzJzzQzzXzzfzzmzztzz1zz8z0Dz0Lz0Sz0Zz0hz0oz0vz03z0-z1Fz1Nz1Uz1cz2I0ZL0ZS0Z50aB0aJ0aQ0aY0ag0an0av0a30a_0bG0bt0b10b90cE0eX0ef0en0e-0fG0fO0fV0fd0fl0ft0f00f80gE0gM0gT0gb0gj0gr0gy0g60hC0hK0hR0hZ0hh0hp0hw0h40iA0iH0iP0iX0if0jN1GF1GO1GW1Ge1Gm1Gv1G31G_1HH1HQ1HY1Hg1Hp1Hx1H51IB1IK1Iz1I71Jt1LZ1Lh1Lp1L61MC1MK1MS1Mb1Mj1Mr1M01M81NE1NM1NV1Nd1Nl1Nu1N21N-1OG1OP1OX1Of1On1Ow1O41PA1PJ1PR1PZ1Ph1Pq1Py1P61QT1Qb1y_1zI1zQ1zZ1zi1zr1zz1z810F10O10X10f10o10x10611C11L12A12j12s14e14n14415B15K15T15b15k15t15215_16H16Q16Z16i16q16z16817F17O17W17f17o17x17518C18L18U18d18l18u18319A19I19R19a19j19s2gB2gL2gU2ge2gn2gx2g62hD2hN2hW2hg2hp2hz2h82iG2iP2iZ2is2i12i_2jl2ju2kd2kn2lg2lp2l82mG2mZ2mi2mr2m12m-2nI2nR2nb2nk2nu2n32oB2oK2oU2od2on2ow2o62pD2pN2pW2pf2pp2py2p82qF2qP2qY2qi2qr3NE3NO3NZ3Nj3Nt3N33OC3OM3OW3Oh3Or3O13O_3PK3PU3Pe3P93QH3Qm3Qx3Q73Ss3S23TB3TL3TV3Tq3T03T-3UJ3UT3Ud3Un3Uy3U83VG3VR3Vb3Vl3Vv3V63WE3WO3WZ3Wj3Wt3W33XC3XM3XW3Xh3Xr36H36S36d36o36z36-37J37U37q38M38i38439k39v3963-G3-R3_03__4AK4BY4Bj4Bu4B54CE4CP4Ca4Cm4Cx4C84DH4DS4Dd4Do4Dz4D-4EJ4EU4Ef4Eq4og4os4pd4pp4p24qm4qz4q_4rL4rX4t24uO4un4uz4u_4vL4vX4vk4vw4v84wI4wU4wh4wt5VT5Vh5WK5WX5Wl5Xb5Xp5X25YE5YS5a15br5b55cG5cU5ch5cv5c96Cy6DB6DQ6Df6Ed6Es6E76FL6Fa6JA6JP6Je6Kc6wL6wd6xB6xT6xl6x36yJ6yb62X7dU7dp7eU7ep7e-7fT7go8Kh8K78LU8Lu8MI8Mh8QJ83184285X";
  const $ = s => document.querySelector(s);
  const stage = $('.hero'), orb = $('#orb');
  if (!stage || !orb) return;
  const signedIn = () => document.documentElement.classList.contains('in');
  const MOB = document.documentElement.classList.contains('mob');
  const reduce = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) { return false; } })();
  let opened = false;
  /* returning from the live map with the back button: skip the dot */
  /* Ali 09:37Z: no red-dot entry screen any more; the website opens straight away */
  openSite(true);
  orb.addEventListener('click', () => { if (opened) { signedIn() ? build() : askJoin(); return; } signedIn() ? build() : openSite(); });
  /* scrolling at the dot goes to the website (Ali 08:25Z) */
  const scrollOpen = e => { if (opened || building) return; if (e.type === 'keydown' && !['ArrowDown', 'PageDown', ' ', 'End'].includes(e.key)) return; if (e.type === 'wheel' && e.deltaY <= 0) return; openSite(); };
  addEventListener('wheel', scrollOpen, { passive: true }); addEventListener('keydown', scrollOpen);
  let ty0 = null; addEventListener('touchstart', e => { ty0 = e.touches[0].clientY; }, { passive: true });
  addEventListener('touchmove', e => { if (ty0 != null && ty0 - e.touches[0].clientY > 30) { ty0 = null; scrollOpen({ type: 'touch' }); } }, { passive: true });

  /* pressing the dot again when signed out: "Join as spectator?" -> sign-up */
  function askJoin() {
    if (document.querySelector('.ask')) return;
    const a = document.createElement('div'); a.className = 'ask'; a.setAttribute('role', 'dialog'); a.setAttribute('aria-modal', 'true'); a.setAttribute('aria-labelledby', 'askT');
    a.innerHTML = `<div class="askc"><div class="aske"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 12S5.5 4.5 12 4.5 22.5 12 22.5 12 18.5 19.5 12 19.5 1.5 12 1.5 12z"/><circle cx="12" cy="12" r="3.2"/></svg></div>
      <h3 id="askT">Join as spectator?</h3><p>Make a free account to watch riders live on the map from your computer, chat with them and set up your profile.</p>
      <div class="askb"><a class="btn w" href="/map/?join=1">Join as spectator</a><button class="btn g" type="button" data-x>Not now</button></div>
      <p class="asks">Already have an account? <a href="/map/?signin=1">Sign in</a></p></div>`;
    document.body.append(a); requestAnimationFrame(() => a.classList.add('on'));
    const close = () => { a.classList.remove('on'); setTimeout(() => a.remove(), 300); removeEventListener('keydown', esc); orb.focus(); };
    const esc = e => { if (e.key === 'Escape') close(); };
    a.addEventListener('click', e => { if (e.target === a || e.target.closest('[data-x]')) close(); });
    addEventListener('keydown', esc); setTimeout(() => a.querySelector('.btn.w').focus(), 60);
  }

  /* ---------- signed out: dot floats up, website appears ---------- */
  function openSite(instant) {
    opened = true; try { sessionStorage.setItem('pl:site:open', '1'); } catch (_) {}
    document.body.classList.add('open'); if (instant) document.body.classList.add('instant');
    document.body.classList.remove('gate');
    window.PLSite && PLSite.startHero && PLSite.startHero();
    setTimeout(() => document.body.classList.remove('instant'), 50);
  }

  /* ---------- signed in: construction animation -> real globe -> live map ---------- */
  let dots = null;
  function landDots() {
    if (dots) return dots;
    const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', q = {}; for (let i = 0; i < 64; i++) q[A[i]] = i;
    const o = [];
    for (let i = 0; i < LAND.length; i += 3) { const v = (q[LAND[i]] << 12) | (q[LAND[i + 1]] << 6) | q[LAND[i + 2]]; o.push([((v % 720) / 2 - 180) * Math.PI / 180, (Math.floor(v / 720) / 2 - 90) * Math.PI / 180, Math.random()]); }
    return dots = o;
  }
  let building = false;
  /* opt (from "Open the live map"): { x, y, r0, lng, lat, auto } = start from the white circle, end on the visitor's spot,
     then zoom in by itself and open the live map */
  function build(opt) {
    if (building) return; building = true; opt = opt || {};
    const auto = !!opt.auto, white = !!opt.white, gate = !!opt.gate;
    document.body.classList.add('building'); document.body.classList.remove('gate');
    const cv = document.createElement('canvas'); cv.className = 'gbuild'; document.body.append(cv);
    const hud = document.createElement('div'); hud.className = 'ghud'; hud.innerHTML = '<b>Building your globe</b><span></span><i><em></em></i>'; document.body.append(hud);
    const cap = hud.querySelector('b'), co = hud.querySelector('span'), bar = hud.querySelector('em');
    const g = cv.getContext('2d'), D = landDots();
    const o = orb.getBoundingClientRect(), ox = opt.x != null ? opt.x : o.left + o.width / 2, oy = opt.y != null ? opt.y : o.top + o.height / 2, r0 = opt.r0 || 9;
    const endLng = opt.lng != null ? opt.lng : 55.27, endLat = opt.lat != null ? opt.lat : 25.2;
    let W, H, dp, R, cx, cy;
    const size = () => { W = innerWidth; H = innerHeight; dp = Math.min(2, devicePixelRatio || 1); cv.width = W * dp; cv.height = H * dp; R = Math.min(W, H) * 0.34; cx = W / 2; cy = H / 2; };
    size(); addEventListener('resize', size);
    const cl = x => x < 0 ? 0 : x > 1 ? 1 : x, k = (t, a, b) => cl((t - a) / (b - a)), eo = x => 1 - Math.pow(1 - x, 3), eio = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    const P0 = Math.max(-60, Math.min(60, endLat)) * Math.PI / 180, sP0 = Math.sin(P0), cP0 = Math.cos(P0);
    const L_START = endLng + 85; let L0 = L_START * Math.PI / 180; /* turns west onto Dubai (or onto you) */
    const proj = (lo, la, r, x0, y0) => { const cl2 = Math.cos(la), d = lo - L0, z = sP0 * Math.sin(la) + cP0 * cl2 * Math.cos(d);
      return [x0 + r * cl2 * Math.sin(d), y0 - r * (cP0 * Math.sin(la) - sP0 * cl2 * Math.cos(d)), z]; };
    const DUR = reduce ? 0.6 : 2.3 /* Ali 10:17Z Dec 17: half as long */, t0 = performance.now(); let raf = 0, done = false, hm = null, hmEl = null;
    /* the real globe loads underneath while the drawing runs */
    hmEl = document.createElement('div'); hmEl.className = 'gglobe'; document.body.insertBefore(hmEl, cv);
    const zFor = r => Math.log2(r * 2 * Math.PI / 512);
    hm = window.PLHero ? PLHero.mount(hmEl, { globe: { center: [endLng, endLat], zoom: zFor(R) + 0.12 }, onLoad: m => { if (!auto && !gate) m.on('zoom', () => { if (!entering && m.getZoom() > zFor(R) + 0.6) enter(); }); }, onFail: () => { if (auto && !gate) setTimeout(enter, 4600); } }) : null;
    /* the live map loads hidden underneath while the globe builds, so the hand-over has no loading screen */
    const app = preload(endLng, endLat, gate ? { gate: () => formed, authed: () => { if (formed) signedInNow(); } } : null);
    let formed = false;
    const frame = now => {
      raf = requestAnimationFrame(frame);
      const t = (now - t0) / 1000 * (4.6 / DUR);
      g.setTransform(dp, 0, 0, dp, 0, 0); g.clearRect(0, 0, W, H);
      /* 1. the dot leaves its spot and grows into the globe outline */
      const gr = eio(k(t, 0, 0.9));
      const x0 = ox + (cx - ox) * gr, y0 = oy + (cy - oy) * gr, r = r0 + (R - r0) * gr;
      L0 = (L_START - (L_START - endLng) * eio(k(t, 0, 4.5))) * Math.PI / 180;
      /* shock rings */
      for (let i = 0; i < 3; i++) { const f = k(t, 0.1 + i * 0.18, 1.1 + i * 0.18); if (f > 0 && f < 1) { g.beginPath(); g.arc(x0, y0, r + f * R * 0.6, 0, Math.PI * 2); g.strokeStyle = `rgba(232,48,74,${0.5 * (1 - f)})`; g.lineWidth = 2; g.stroke(); } }
      /* red core fades as it becomes the sphere */
      const core = 1 - k(t, 0.6, 1.3);
      if (core > 0) { const gd = g.createRadialGradient(x0, y0, 0, x0, y0, r); gd.addColorStop(0, white ? `rgba(255,255,255,${core})` : `rgba(255,70,90,${core})`); gd.addColorStop(1, white ? `rgba(255,255,255,${core})` : `rgba(232,48,74,${core * 0.85})`); g.beginPath(); g.arc(x0, y0, r, 0, Math.PI * 2); g.fillStyle = gd; g.fill(); }
      /* dark sphere body */
      const body = k(t, 0.8, 1.6);
      if (body > 0) { const gd = g.createRadialGradient(x0 - r * .35, y0 - r * .4, r * .1, x0, y0, r); gd.addColorStop(0, `rgba(34,34,38,${body})`); gd.addColorStop(1, `rgba(14,14,16,${body})`); g.beginPath(); g.arc(x0, y0, r, 0, Math.PI * 2); g.fillStyle = gd; g.fill(); }
      /* 2. outline draws round */
      const ol = eo(k(t, 0.7, 1.5));
      if (ol > 0) { g.beginPath(); g.arc(x0, y0, r, -Math.PI / 2, -Math.PI / 2 + ol * Math.PI * 2); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1.4; g.stroke(); }
      /* rim ticks every 10 degrees */
      const tk = k(t, 1.0, 1.8);
      if (tk > 0) { g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 1; for (let a = 0; a < 36 * tk; a++) { const an = a / 36 * Math.PI * 2 - Math.PI / 2, l = a % 3 ? 5 : 11; g.beginPath(); g.moveTo(x0 + Math.cos(an) * (r + 5), y0 + Math.sin(an) * (r + 5)); g.lineTo(x0 + Math.cos(an) * (r + 5 + l), y0 + Math.sin(an) * (r + 5 + l)); g.stroke(); } }
      /* 3. latitude lines, then longitude lines, each drawn as it is "surveyed" */
      const line = (pts, f, a) => { const n = Math.floor(pts.length * f); if (n < 2) return; g.beginPath(); let pen = false;
        for (let i = 0; i < n; i++) { const p = pts[i]; if (p[2] > 0) { pen ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); pen = true; } else pen = false; }
        g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = 0.9; g.stroke(); };
      const fadeGrid = 1 - 0.65 * k(t, 3.0, 3.8);
      for (let j = -4; j <= 4; j++) { const f = eo(k(t, 1.2 + (j + 4) * 0.07, 2.0 + (j + 4) * 0.07)); if (!f) continue; const la = j * 20 * Math.PI / 180, pts = [];
        for (let i = 0; i <= 96; i++) pts.push(proj(i / 96 * Math.PI * 2 - Math.PI, la, r, x0, y0)); line(pts, f, (j ? 0.28 : 0.55) * fadeGrid); }
      for (let j = 0; j < 12; j++) { const f = eo(k(t, 1.6 + j * 0.06, 2.4 + j * 0.06)); if (!f) continue; const lo = j * 30 * Math.PI / 180, pts = [];
        for (let i = 0; i <= 64; i++) pts.push(proj(lo, (i / 64 - 0.5) * Math.PI, r, x0, y0)); line(pts, f, 0.28 * fadeGrid); }
      /* 4. a scanning meridian sweeps round and drops every land dot */
      const sc = k(t, 2.1, 3.3);
      if (sc > 0) {
        const scanLo = L0 - Math.PI / 2 + sc * Math.PI;
        for (const d of D) {
          let rel = d[0] - (L0 - Math.PI / 2); rel = ((rel % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
          if (rel > sc * Math.PI && sc < 1) continue;
          const p = proj(d[0], d[1], r, x0, y0); if (p[2] <= 0.02) continue;
          const age = sc < 1 ? cl((sc * Math.PI - rel) / 0.35) : 1, s = (0.6 + 0.9 * p[2]) * (age < 1 ? 1.6 - 0.6 * age : 1);
          g.fillStyle = age < 1 ? `rgba(255,${Math.round(90 + 165 * age)},${Math.round(100 + 155 * age)},${0.95})` : `rgba(220,220,226,${0.35 + 0.6 * p[2]})`;
          g.fillRect(p[0] - s / 2, p[1] - s / 2, s, s);
        }
        if (sc < 1) { const pts = []; for (let i = 0; i <= 64; i++) pts.push(proj(scanLo, (i / 64 - 0.5) * Math.PI, r, x0, y0)); g.shadowColor = '#e8304a'; g.shadowBlur = 12; line(pts, 1, 0.9); g.strokeStyle = '#e8304a'; g.shadowBlur = 0; }
      }
      /* 5. Dubai lights up */
      const pin = k(t, 3.5, 4.2);
      if (pin > 0) { const p = proj(endLng * Math.PI / 180, endLat * Math.PI / 180, r, x0, y0); if (p[2] > 0) { g.beginPath(); g.arc(p[0], p[1], 4, 0, Math.PI * 2); g.fillStyle = '#e8304a'; g.fill(); g.beginPath(); g.arc(p[0], p[1], 4 + 18 * ((t * 1.4) % 1), 0, Math.PI * 2); g.strokeStyle = `rgba(232,48,74,${1 - ((t * 1.4) % 1)})`; g.lineWidth = 1.5; g.stroke(); } }
      /* HUD */
      const pc = Math.round(100 * k(t, 0.2, 4.0));
      cap.textContent = pc < 30 ? 'Building your globe' : pc < 60 ? 'Surveying the land' : pc < 95 ? (opt.here ? 'Finding you' : 'Finding riders') : 'Live map ready';
      const lg = ((L0 * 180 / Math.PI + 540) % 360) - 180;
      co.textContent = `${Math.abs(lg).toFixed(4)}° ${lg < 0 ? 'W' : 'E'}  ·  ${Math.abs(endLat).toFixed(4)}° ${endLat < 0 ? 'S' : 'N'}  ·  ${pc}%`; bar.style.width = pc + '%';
      if (!formed) hud.classList.toggle('on', t > 0.5);
      if (t >= 4.6 && !done) { done = true; handoff(); }
    };
    raf = requestAnimationFrame(frame);
    function handoff() {
      const ready = hm && hm.map && hmEl.classList.contains('hm-on');
      if (!ready) { if (!hmEl.classList.contains('hm-fail')) { setTimeout(handoff, 200); return; } if (gate) { formed = true; askCreds(); return; } enter(); return; }
      try { hm.map.jumpTo({ center: [endLng, endLat], zoom: zFor(R) + 0.12 }); } catch (_) {}
      document.body.classList.add('globe');
      cv.classList.add('out'); setTimeout(() => { cancelAnimationFrame(raf); cv.remove(); }, 450);
      if (gate) {
        /* signed out (Ali 20:56Z Dec 17): as soon as the globe has formed it blurs and the sign-in comes up on top */
        formed = true; hm.hold = true;
        setTimeout(askCreds, 250);
        return;
      }
      if (auto) {
        /* slowly zoom into the visitor's spot, then open the live map */
        hm.hold = true;
        hud.innerHTML = `<b>${opt.here ? 'Zooming in on you' : 'Zooming in on Dubai'}</b><span>Opening the live map as a spectator</span>`; hud.classList.add('on', 'tip');
        setTimeout(enter, 150);
        return;
      }
      hud.innerHTML = '<b>You are a spectator</b><span>Scroll to zoom into the live map</span>'; hud.classList.add('on', 'tip');
      const go = document.createElement('button'); go.className = 'btn w genter'; go.type = 'button'; go.textContent = 'Open the live map'; go.onclick = enter; document.body.append(go);
      const back = document.createElement('button'); back.className = 'btn g gback'; back.type = 'button'; back.textContent = 'Website'; back.onclick = () => { try { sessionStorage.setItem('pl:site:open', '1'); } catch (_) {} location.reload(); }; document.body.append(back);
    }
    /* signed out: blur the globe, show the sign-in frame, and a way back to the website */
    function askCreds() {
      hud.classList.remove('on');
      if (app.authed) { signedInNow(); return; }
      document.body.classList.add('gblur');
      app.gate();
      if (!document.querySelector('.gback')) {
        const back = document.createElement('button'); back.className = 'btn g gback gtop'; back.type = 'button'; back.textContent = 'Website';
        back.onclick = () => { try { sessionStorage.setItem('pl:site:open', '1'); } catch (_) {} location.href = '/'; }; document.body.append(back);
      }
    }
    /* signed in inside the frame: un-blur, zoom in and reveal the app the frame is now starting */
    function signedInNow() {
      if (entering) return;
      document.documentElement.classList.add('in');
      document.body.classList.remove('gblur'); document.body.classList.add('gauthed');
      const b = document.querySelector('.gback.gtop'); if (b) b.remove();
      hud.innerHTML = '<b>Signed in</b><span>Opening the live map</span>'; hud.classList.add('on', 'tip');
      setTimeout(enter, 600);
    }
    let entering = false;
    /* zoom the globe down onto the spot, then fade the already-loaded live map in on the very same view */
    function enter() {
      if (entering) return; entering = true;
      document.body.classList.add('zooming');
      const m = hm && hm.map;
      let landed = false;
      const land = () => { if (landed) return; landed = true; app.show(); };
      if (!m) { app.show(true); return; }
      try { hm.hold = true; m.stop(); m.flyTo({ center: [endLng, endLat], zoom: 12, pitch: 0, bearing: 0, duration: reduce ? 0 : 1400, curve: 1.3, essential: true }); m.once('moveend', land); } catch (_) { land(); }
      setTimeout(land, 2100);
    }
  }
  /* the app in a hidden frame (Ali 09:38Z: no cut to a loading screen) */
  function preload(lng, lat, gh) {
    const base = /^\/site\//.test(location.pathname) ? '/index.html' : '/map/';
    const dest = MOB ? '/?app=1#live' : '/map/#live';
    const f = document.createElement('iframe'); f.className = 'gapp'; f.title = 'Pitlean live map'; f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
    f.src = base + '?hand=' + lng.toFixed(5) + ',' + lat.toFixed(5) + '#live';
    document.body.append(f);
    let ready = false, want = false, shown = false;
    const go = () => {
      if (shown) return; shown = true;
      f.classList.add('on'); f.removeAttribute('aria-hidden'); f.tabIndex = 0;
      setTimeout(() => {
        try { f.contentWindow.postMessage({ pl: 'reveal' }, location.origin); } catch (_) {}
        try { history.replaceState(null, '', dest); document.title = 'Pitlean'; } catch (_) {}
        document.body.classList.add('inapp'); try { f.focus(); } catch (_) {}
      }, 360);
    };
    let gateUp = false;
    const api = {
      authed: false,
      /* show the frame's sign-in over the blurred globe (it is see-through apart from the card) */
      gate() { gateUp = true; if (api.gateReady) { f.classList.add('gate'); f.removeAttribute('aria-hidden'); f.tabIndex = 0; try { f.focus(); } catch (_) {} } },
      gateReady: false,
      show(now) {
        want = true; if (ready) { go(); return; }
        /* the frame is slow or broken: open the live map the ordinary way */
        setTimeout(() => { if (!shown) location.href = dest; }, now ? 0 : 9000);
      }
    };
    addEventListener('message', e => {
      if (e.origin !== location.origin || !e.data) return;
      const m = e.data.pl;
      if (m === 'ready') { ready = true; if (want) go(); }
      else if (m === 'gate' && gh) { api.gateReady = true; if (gateUp) api.gate(); }
      else if (m === 'authed' && gh) { api.authed = true; f.classList.remove('gate'); gh.authed(); }
    });
    return api;
  }
  /* "Open the live map" when signed in (Ali 08:32Z): ask for the location first, then the white pill flies to the
     middle, turns into a circle, the circle builds into the globe and the globe zooms in on you */
  let living = false;
  function askLoc() {
    return new Promise(res => {
      const a = document.createElement('div'); a.className = 'ask'; a.setAttribute('role', 'dialog'); a.setAttribute('aria-modal', 'true'); a.setAttribute('aria-labelledby', 'locT');
      a.innerHTML = `<div class="askc"><div class="aske loc"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.6"/></svg></div>
        <h3 id="locT">Share your location?</h3><p>The globe zooms in on where you are and the live map opens there. Spectators never show up on the map.</p>
        <div class="askb"><button class="btn w" type="button" data-y>Share location</button><button class="btn g" type="button" data-x>Not now</button></div></div>`;
      document.body.append(a); requestAnimationFrame(() => a.classList.add('on'));
      let done = false;
      const fin = v => { if (done) return; done = true; removeEventListener('keydown', esc); a.classList.remove('on'); setTimeout(() => a.remove(), 300); res(v); };
      const esc = e => { if (e.key === 'Escape') fin(null); };
      addEventListener('keydown', esc);
      a.addEventListener('click', e => {
        if (e.target === a) { fin(null); return; }
        if (e.target.closest('[data-x]')) { fin(false); return; }
        const y = e.target.closest('[data-y]'); if (!y) return;
        if (!navigator.geolocation) { fin(false); return; }
        y.disabled = true; y.textContent = 'Waiting for your browser';
        navigator.geolocation.getCurrentPosition(p => fin({ lng: p.coords.longitude, lat: p.coords.latitude }), () => fin(false), { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 });
      });
      setTimeout(() => a.querySelector('[data-y]').focus(), 60);
    });
  }
  async function live(btn, o) {
    if (living || building) return; living = true;
    const gate = !!(o && o.gate);
    const at = gate ? false : await askLoc();
    if (at === null) { living = false; btn && btn.focus(); return; } /* closed the box: stay on the website */
    const b = btn.getBoundingClientRect(), W = innerWidth, H = innerHeight, D = 96;
    const m = document.createElement('div'); m.className = 'morph'; m.innerHTML = btn.innerHTML;
    Object.assign(m.style, { left: b.left + 'px', top: b.top + 'px', width: b.width + 'px', height: b.height + 'px' });
    document.body.append(m); btn.style.visibility = 'hidden';
    document.body.classList.add('morphing');
    const go = () => { building = false; build(Object.assign({ x: W / 2, y: H / 2, r0: D / 2, auto: !gate, gate, white: true }, at ? { lng: at.lng, lat: at.lat, here: true } : {})); setTimeout(() => m.remove(), 120); };
    if (reduce || !m.animate) { go(); return; }
    const ease = 'cubic-bezier(.65,0,.35,1)';
    /* 1. fly to the middle of the screen */
    await m.animate([{ left: b.left + 'px', top: b.top + 'px' }, { left: (W - b.width) / 2 + 'px', top: (H - b.height) / 2 + 'px' }], { duration: 375, easing: ease, fill: 'forwards' }).finished;
    /* 2. squeeze into a round circle */
    m.classList.add('round');
    await m.animate([{ left: (W - b.width) / 2 + 'px', top: (H - b.height) / 2 + 'px', width: b.width + 'px', height: b.height + 'px' },
      { left: (W - D) / 2 + 'px', top: (H - D) / 2 + 'px', width: D + 'px', height: D + 'px' }], { duration: 325, easing: ease, fill: 'forwards' }).finished;
    /* 3. a soft breath, then it becomes the globe */
    await m.animate([{ transform: 'scale(1)', boxShadow: '0 0 0 0 rgba(255,255,255,.35)' }, { transform: 'scale(1.06)', boxShadow: '0 0 0 22px rgba(255,255,255,0)' }, { transform: 'scale(1)', boxShadow: '0 0 0 0 rgba(255,255,255,0)' }], { duration: 350, easing: 'ease-in-out' }).finished;
    go();
  }
  window.PLGlobe = { live, join: btn => live(btn, { gate: true }) };
  /* coming from another page's "Open the live map" */
  if (/[?&]go=live\b/.test(location.search) && signedIn()) {
    history.replaceState(null, '', '/');
    if (!opened) openSite(true);
    setTimeout(() => { const b = document.querySelector('.acct .olmb'); b && live(b); }, 400);
  }
  if (/[?&]go=join\b/.test(location.search) && !signedIn()) {
    history.replaceState(null, '', '/');
    if (!opened) openSite(true);
    setTimeout(() => { const b = document.querySelector('.acct .olmb'); b && live(b, { gate: true }); }, 400);
  }
  /* prefetch the app for signed-in visitors so the hand-over is quick */
  if (signedIn()) { const l = document.createElement('link'); l.rel = 'prefetch'; l.href = '/map/'; document.head.append(l); }
})();
