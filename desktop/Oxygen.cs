using System;
using System.IO;
using System.Linq;
using System.Drawing;
using System.Diagnostics;
using System.Windows.Forms;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Web.WebView2.Core;

class Oxygen : Form {
    static readonly string Root=AppDomain.CurrentDomain.BaseDirectory;
    static readonly string AppDir=Path.Combine(Root,"app");
    static readonly string DataDir=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Oxygen Desktop");
    const string Home="https://oxygen.example/index.html";
    readonly WebView2 web=new WebView2();
    readonly bool test;
    bool running;
    readonly Timer timer=new Timer { Interval=1800000 };
    readonly string testRoot=Path.Combine(Path.GetTempPath(),"OxyTest-"+Guid.NewGuid().ToString("N"));
    public Oxygen(bool testing){
        test=testing;
        Text="Oxygen Desktop · Black Gold";
        Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition=FormStartPosition.CenterScreen;
        MinimumSize=new Size(880,640);
        ClientSize=new Size(1272,816);
        BackColor=Color.FromArgb(17,17,16);
        if(test){ShowInTaskbar=false;Opacity=0;}
        web.Dock=DockStyle.Fill;
        web.DefaultBackgroundColor=BackColor;
        Controls.Add(web);
        Shown+=Init;
        timer.Tick+=async delegate{await RefreshData("");};
    }
    void Send(string msg){
        if(!IsDisposed && web.CoreWebView2!=null)web.CoreWebView2.PostWebMessageAsString(msg);
    }
    async Task RefreshData(string mode){
        if(running||test)return;
        running=true;
        Send("busy");
        try{
            var info=new ProcessStartInfo(Path.Combine(Root,"Update","Update.exe"),mode){
                UseShellExecute=false,CreateNoWindow=true,WorkingDirectory=Root,WindowStyle=ProcessWindowStyle.Hidden};
            var code=await Task.Run(delegate{
                using(var p=Process.Start(info)){
                    if(!p.WaitForExit(240000)){p.Kill();throw new TimeoutException("Update timeout");}
                    return p.ExitCode;
                }
            });
            if(code!=0)throw new Exception("Update "+code);
            Send("ready");
        }catch(Exception ex){Send("error");Log(ex.Message);}
        finally{running=false;}
    }
    void Log(string text){
        Directory.CreateDirectory(DataDir);
        File.AppendAllText(Path.Combine(DataDir,test?"test.log":"oxygen.log"),DateTime.Now.ToString("s")+" "+text+Environment.NewLine);
    }
    async void Init(object sender,EventArgs args){
        try {
            Directory.CreateDirectory(DataDir);
            string user=test?testRoot:Path.Combine(DataDir,"View");
            var env=await CoreWebView2Environment.CreateAsync(null,user);
            await web.EnsureCoreWebView2Async(env);
            var view=web.CoreWebView2;
            view.Settings.AreDevToolsEnabled=false;
            view.Settings.AreHostObjectsAllowed=false;
            view.Settings.AreDefaultContextMenusEnabled=false;
            view.Settings.IsStatusBarEnabled=false;
            view.SetVirtualHostNameToFolderMapping("oxygen.example",AppDir,CoreWebView2HostResourceAccessKind.DenyCors);
            string photos=Path.Combine(DataDir,"Albums");
            Directory.CreateDirectory(photos);
            view.SetVirtualHostNameToFolderMapping("albums.oxygen.example",photos,CoreWebView2HostResourceAccessKind.DenyCors);
            view.NavigationStarting+=(s,e)=>{if(e.Uri!=Home)e.Cancel=true;};
            view.PermissionRequested+=(s,e)=>{e.State=CoreWebView2PermissionState.Deny;};
            // The dashboard renders its saved data, not a third-party site.
            // Prevent the WebView from launching another window or browser.
            view.NewWindowRequested+=(s,e)=>{e.Handled=true;};
            view.WebMessageReceived+=async(s,e)=>{
                if(e.Source!=Home)return;
                string msg=e.TryGetWebMessageAsString();
                if(msg=="load"){
                    var file=Path.Combine(DataDir,"reports.json");
                    try{
                        if(!test && File.Exists(file))Send("data"+await Task.Run(()=>File.ReadAllText(file)));
                        else Send("seed");
                    }catch(IOException ex){Send("error");Log(ex.Message);}
                    catch(UnauthorizedAccessException ex){Send("error");Log(ex.Message);}
                }else if(msg=="sync"){await RefreshData("--quick");}
                else if(msg=="sync-deep"){await RefreshData("--deep");}
                else if(msg=="auto"&&!test){timer.Start();await RefreshData("--quick");}
                else if(msg=="done"&&test){await Check();}
            };
            view.Navigate(Home);
        }catch(Exception ex){
            Log(ex.ToString());
            if(!test)MessageBox.Show("Не удалось открыть приложение. Проверьте наличие Microsoft Edge WebView2 и папки app.\n"+ex.Message,Text);
            Environment.ExitCode=1;Close();
        }
    }
    async Task Check(){
        try{
            await Task.Delay(500);
            string result=await web.ExecuteScriptAsync("JSON.stringify([D.rows.length,D.stats.length,D.w.length,document.querySelector('h1').textContent])");
            Log(result);
            if(result=="null")throw new Exception("UI missing");
            var folder=Path.Combine(Root,"..","Примеры");
            Directory.CreateDirectory(folder);
            if(await web.ExecuteScriptAsync("tab===0 && document.querySelector('#screen .box').classList.contains('board') && getComputedStyle(document.body).getPropertyValue('--mint').trim()==='#e3c28a'")!="true")
                throw new Exception("Black Gold farm screen missing");
            using(var f=File.Create(Path.Combine(folder,"Oxygen-Black-Gold.png")))
                await web.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,f);
            if(await web.ExecuteScriptAsync("(() => {const row=document.querySelector('.farm-row[data-id=p119801]'); if(!row)return false; row.click(); const detail=document.querySelector('#modal .farm-report'); const ok=!!detail&&detail.innerText.includes('56:50')&&detail.innerText.includes('Zenith Etalon Mugga')&&!detail.querySelector('a[href]'); document.querySelector('#modal').close(); return ok;})()")!="true")
                throw new Exception("The farm row did not open its original report");
            if(await web.ExecuteScriptAsync("Array.from({length:7},(_,i)=>{nav(i);return document.querySelector('#screen').innerText.trim().length>0&&!document.querySelector('#screen a[href]')}).every(Boolean)")!="true")
                throw new Exception("One or more screens did not render");
            if(await web.ExecuteScriptAsync("nav(6); !!document.querySelector('#recent-points') && latestFishingPoints(D.rows,D.asof).length===100 && document.querySelectorAll('.point-list > .point-card').length===100 && !document.getElementById('guide-nick') && !Array.from(document.querySelectorAll('#menu button')).some(b=>b.textContent.includes('Профиль')) && typeof miniGuideScreen==='undefined'")!="true")
                throw new Exception("Recent fishing reports did not render");
            if(await web.ExecuteScriptAsync("(() => {const a=document.querySelector('#recent-points .point-list article'); if(!a || !document.querySelector('#points-filter-exact') || document.querySelectorAll('#points-filter-method option').length!==5)return false; pointPreview(a.dataset.id); return !!document.querySelector('#points-side .point-details') && !document.querySelector('#points-side a[href]');})()")!="true")
                throw new Exception("Fishing points workspace did not open a preview");

        }catch(Exception ex){Log(ex.ToString());Environment.ExitCode=2;}
        Close();
    }
    [STAThread] static void Main(string[] args){
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        bool test=args.Contains("--check");
        using(var mutex=new System.Threading.Mutex(false,test?"Local\\OxygenDemo":"Local\\OxygenDesktop.RF4")){
            if(!mutex.WaitOne(0))return;
            Application.Run(new Oxygen(test));
        }
    }
}
