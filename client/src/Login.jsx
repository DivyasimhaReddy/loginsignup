.then(result => {
    console.log(result);
    if (result.data === "Success" || result.data?.status === "Success") {
        localStorage.setItem('user', JSON.stringify({
            name: result.data?.name || email.split('@')[0],
            email: result.data?.email || email
        }));
        navigate('/home');
    } else {
        alert(result.data || "Invalid email or password");
    }
})
